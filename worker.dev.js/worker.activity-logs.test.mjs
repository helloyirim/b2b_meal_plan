import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./worker.management-goals.dev.js", import.meta.url), "utf8");
const worker = (await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`)).default;

class MemoryKV {
  constructor(initial = {}) { this.values = new Map(Object.entries(initial)); }
  async get(key) { return this.values.get(key) ?? null; }
  async put(key, value) { this.values.set(key, String(value)); }
  async delete(key) { this.values.delete(key); }
}

class MemoryD1Statement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  async run() {
    if (this.db.failWrites && /INSERT INTO activity_logs/.test(this.sql)) throw new Error("D1 unavailable");
    if (/INSERT INTO activity_logs/.test(this.sql)) {
      const [id, occurred_at, occurred_at_ms, actor_id, actor_name, actor_role, menu_key,
        action_type, target_type, target_id, target_name, summary, details_json, request_id,
        source_method, source_path] = this.args;
      if (!this.db.rows.some((row) => row.request_id === request_id)) {
        this.db.rows.push({ id, occurred_at, occurred_at_ms, actor_id, actor_name, actor_role,
          menu_key, action_type, target_type, target_id, target_name, summary, details_json,
          request_id, source_method, source_path });
      }
    }
    if (/DELETE FROM activity_logs/.test(this.sql)) {
      const cutoff = this.args[0];
      this.db.rows = this.db.rows.filter((row) => row.occurred_at_ms >= cutoff);
    }
    return { success: true };
  }
  async all() {
    if (/GROUP BY actor_id/.test(this.sql)) {
      const latest = new Map();
      for (const row of this.db.rows) latest.set(`${row.actor_id}\0${row.actor_name}`, row);
      return { results: [...latest.values()].map((row) => ({ actor_id: row.actor_id, actor_name: row.actor_name, last_seen: row.occurred_at_ms })) };
    }
    return { results: [...this.db.rows].sort((a, b) => b.occurred_at_ms - a.occurred_at_ms) };
  }
}

class MemoryD1 {
  constructor() { this.rows = []; this.failWrites = false; }
  prepare(sql) { return new MemoryD1Statement(this, sql); }
}

function createEnv() {
  const users = [
    { id: "admin", pw: "admin-password", name: "관리자", role: "ADMIN", active: true },
    { id: "user", pw: "user-password", name: "일반 사용자", role: "USER", active: true },
    { id: "viewer", pw: "viewer-password", name: "조회 사용자", role: "VIEWER", active: true },
  ];
  return { B2B_MEAL_DATA: new MemoryKV({ users: JSON.stringify(users) }), ACTIVITY_LOG_DB: new MemoryD1() };
}

async function call(env, path, { method = "GET", body, token, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (body !== undefined) requestHeaders.set("Content-Type", "application/json");
  if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
  return worker.fetch(new Request(`https://worker.test${path}`, {
    method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
}

async function login(env, id, pw) {
  const response = await call(env, "/auth/login", { method: "POST", body: { id, pw } });
  return { response, data: await response.json() };
}

test("로그인 성공만 기록하고 민감정보를 저장하지 않는다", async () => {
  const env = createEnv();
  const failed = await login(env, "user", "wrong");
  assert.equal(failed.response.status, 401);
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, 0);
  const success = await login(env, "user", "user-password");
  assert.equal(success.response.status, 200);
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, 1);
  assert.equal(env.ACTIVITY_LOG_DB.rows[0].action_type, "LOGIN_SUCCESS");
  assert.equal(env.ACTIVITY_LOG_DB.rows[0].actor_name, "일반 사용자");
  const stored = JSON.stringify(env.ACTIVITY_LOG_DB.rows[0]);
  assert.doesNotMatch(stored, /user-password|passwordHash|passwordSalt|Bearer/i);
});

test("등록·수정·삭제는 실제 변경만 기록한다", async () => {
  const env = createEnv();
  const { data } = await login(env, "admin", "admin-password");
  env.ACTIVITY_LOG_DB.rows.length = 0;
  const event = { id: "evt-1", companyName: "행복한밥상", eventName: "정기 급식", startDate: "2026-12-14", endDate: "2026-12-18" };
  assert.equal((await call(env, "/delivery-events/item", { method: "POST", body: event, token: data.token })).status, 200);
  assert.deepEqual(
    { action: env.ACTIVITY_LOG_DB.rows.at(-1).action_type, id: env.ACTIVITY_LOG_DB.rows.at(-1).target_id, name: env.ACTIVITY_LOG_DB.rows.at(-1).target_name, summary: env.ACTIVITY_LOG_DB.rows.at(-1).summary },
    { action: "CREATE", id: "evt-1", name: "행복한밥상", summary: "12/14~12/18 배송 일정 등록" },
  );
  const count = env.ACTIVITY_LOG_DB.rows.length;
  await call(env, "/delivery-events/item", { method: "POST", body: event, token: data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, count);
  await call(env, "/delivery-events/item", { method: "POST", body: { ...event, endDate: "2026-12-19" }, token: data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "행복한밥상");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "12/14~12/19 배송 일정 수정");
  await call(env, "/delivery-events/evt-1", { method: "DELETE", token: data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "DELETE");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_id, "evt-1");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "행복한밥상");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "12/14~12/19 배송 일정 삭제");
  assert.deepEqual(JSON.parse(env.ACTIVITY_LOG_DB.rows.at(-1).details_json), { startDate: "2026-12-14", endDate: "2026-12-19" });
  const afterDelete = env.ACTIVITY_LOG_DB.rows.length;
  await call(env, "/delivery-events/evt-1", { method: "DELETE", token: data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, afterDelete);
});

test("배송 일정 대상은 단체명·일정명·고유 ID 순으로 대체하고 기존 저장 API도 같은 형식을 사용한다", async () => {
  const env = createEnv();
  const { data } = await login(env, "admin", "admin-password");
  env.ACTIVITY_LOG_DB.rows.length = 0;

  await call(env, "/delivery-events", {
    method: "POST", token: data.token,
    body: { id: "evt-legacy", eventName: "송년 행사", startDate: "2026-12-24" },
  });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "송년 행사");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "12/24 배송 일정 등록");

  await call(env, "/delivery-events/item", {
    method: "POST", token: data.token,
    body: { id: "evt-only", startDate: "2026-12-25" },
  });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "evt-only");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "12/25 배송 일정 등록");
});

test("RAW·일반 수정·특이사항을 헤더 allowlist로 구분한다", async () => {
  const env = createEnv();
  const { data } = await login(env, "admin", "admin-password");
  env.ACTIVITY_LOG_DB.rows.length = 0;
  await call(env, "/blackgoat-sales", { method: "POST", body: { productId: "p1", year: 2026, month: 12, dailyRows: [] }, token: data.token, headers: { "X-B2B-Activity-Type": "sales-raw-import" } });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "RAW_IMPORT");
  await call(env, "/blackgoat-sales", { method: "POST", body: { productId: "p1", year: 2026, month: 11 }, token: data.token, headers: { "X-B2B-Activity-Type": "invalid" } });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "UPDATE");
  await call(env, "/blackgoat-sales", { method: "POST", body: { productId: "p1", notes: { a: { text: "memo" } } }, token: data.token, headers: { "X-B2B-Activity-Type": "sales-note-update" } });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "NOTE_UPDATE");
});

test("계정·상품·식단 변경을 대상별로 기록하고 조회·권한 실패는 기록하지 않는다", async () => {
  const env = createEnv();
  const admin = await login(env, "admin", "admin-password");
  const viewer = await login(env, "viewer", "viewer-password");
  env.ACTIVITY_LOG_DB.rows.length = 0;

  await call(env, "/delivery-events", { token: admin.data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, 0);
  const forbidden = await call(env, "/delivery-events/item", {
    method: "POST", token: viewer.data.token,
    body: { id: "blocked", title: "차단", startDate: "2026-12-02" },
  });
  assert.equal(forbidden.status, 403);
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, 0);

  await call(env, "/users/item", {
    method: "POST", token: admin.data.token,
    body: { id: "new-user", name: "신규 사용자", role: "USER", pw: "temporary-secret" },
  });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "CREATE_ACCOUNT");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "신규 사용자");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "계정 신규 사용자 생성");
  assert.doesNotMatch(env.ACTIVITY_LOG_DB.rows.at(-1).details_json, /temporary-secret/);

  await call(env, "/sales-products/item", {
    method: "POST", token: admin.data.token,
    body: { id: "product-1", name: "상품 1", group: "테스트", active: true },
  });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_type, "sales-product");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_name, "상품 1");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "상품 상품 1 등록");

  await call(env, "/plans", {
    method: "POST", token: admin.data.token,
    body: { id: "plan-1", name: "12월 식단", days: [] },
  });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "CREATE");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).target_type, "meal-plan");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "식단 12월 식단 저장");
  await call(env, "/plans/plan-1", { method: "DELETE", token: admin.data.token });
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).action_type, "DELETE");
  assert.equal(env.ACTIVITY_LOG_DB.rows.at(-1).summary, "식단 12월 식단 삭제");
});

test("ADMIN만 조회·CSV 다운로드할 수 있고 CSV 수식을 무력화한다", async () => {
  const env = createEnv();
  const admin = await login(env, "admin", "admin-password");
  const user = await login(env, "user", "user-password");
  env.ACTIVITY_LOG_DB.rows.push({
    id: "danger", occurred_at: new Date().toISOString(), occurred_at_ms: Date.now(),
    actor_id: "=cmd", actor_name: "+SUM(1,1)", actor_role: "USER", menu_key: "sales",
    action_type: "UPDATE", target_type: "sales-report", target_id: "@target", target_name: "-danger",
    summary: "=HYPERLINK(\"bad\")", details_json: "{}", request_id: "danger-request",
  });
  assert.equal((await call(env, "/activity-logs", { token: user.data.token })).status, 403);
  const list = await call(env, "/activity-logs", { token: admin.data.token });
  assert.equal(list.status, 200);
  const exported = await call(env, "/activity-logs/export", { token: admin.data.token });
  assert.equal(exported.status, 200);
  const bytes = new Uint8Array(await exported.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
  const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  assert.match(csv, /"'=cmd"/);
  assert.match(csv, /"'\+SUM\(1,1\)"/);
  assert.match(csv, /"'=HYPERLINK/);
});

test("중복 request ID는 한 번만 기록하고 D1 장애가 업무 저장을 막지 않는다", async () => {
  const env = createEnv();
  const { data } = await login(env, "admin", "admin-password");
  env.ACTIVITY_LOG_DB.rows.length = 0;
  const headers = { "X-Request-ID": "request-duplicate-001" };
  await call(env, "/delivery-events/item", { method: "POST", body: { id: "a", title: "A", startDate: "2026-12-02" }, token: data.token, headers });
  await call(env, "/delivery-events/item", { method: "POST", body: { id: "b", title: "B", startDate: "2026-12-03" }, token: data.token, headers });
  assert.equal(env.ACTIVITY_LOG_DB.rows.length, 1);
  env.ACTIVITY_LOG_DB.failWrites = true;
  const response = await call(env, "/delivery-events/item", { method: "POST", body: { id: "c", title: "C", startDate: "2026-12-04" }, token: data.token });
  assert.equal(response.status, 200);
  assert.match(env.B2B_MEAL_DATA.values.get("delivery-events"), /"id":"c"/);
});

test("CORS에 활동 유형 및 요청 ID 헤더가 허용된다", async () => {
  const env = createEnv();
  const response = await call(env, "/blackgoat-sales", { method: "OPTIONS" });
  assert.match(response.headers.get("Access-Control-Allow-Headers"), /X-B2B-Activity-Type/);
  assert.match(response.headers.get("Access-Control-Allow-Headers"), /X-Request-ID/);
});
