import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [html, api, activity, sales, navigation, css] = await Promise.all([
  readFile(new URL("index.html", root), "utf8"),
  readFile(new URL("js/api.js", root), "utf8"),
  readFile(new URL("js/admin-activity-logs.js", root), "utf8"),
  readFile(new URL("js/sales-report.js", root), "utf8"),
  readFile(new URL("js/navigation.js", root), "utf8"),
  readFile(new URL("css/admin-activity-logs.css", root), "utf8"),
]);

test("개발 API URL과 기존 API 경로를 유지한다", () => {
  assert.match(api, /https:\/\/b2b-meal-api-dev\.wispy-river-05a7\.workers\.dev/);
  assert.doesNotMatch(api, /const API_URL = "https:\/\/b2b-meal-api\.wispy/);
  assert.match(activity, /\/activity-logs\/export/);
});

test("ADMIN 활동 로그 탭은 7일·50건·KST·필터·CSV 흐름을 제공한다", () => {
  assert.match(html, /id="adminTabActivityLogsButton"/);
  assert.match(html, /id="activityLogFrom"/);
  assert.match(html, /id="activityLogActor"/);
  assert.match(html, /id="activityLogMenu"/);
  assert.match(html, /id="activityLogAction"/);
  assert.match(activity, /6 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(activity, /limit: "50"/);
  assert.match(activity, /timeZone: "Asia\/Seoul"/);
  assert.match(activity, /if \(!isAdmin\(\)\) return/);
  assert.match(navigation, /initActivityLogsPage\(\)/);
  assert.match(css, /activity-log-table/);
});

test("RAW·일반·특이사항 작업 유형 헤더를 기존 API 본문과 함께 전송한다", () => {
  assert.match(sales, /X-B2B-Activity-Type/);
  assert.match(sales, /sales-raw-import/);
  assert.match(sales, /sales-update/);
  assert.match(sales, /sales-note-update/);
  assert.match(api, /options\.headers/);
});
