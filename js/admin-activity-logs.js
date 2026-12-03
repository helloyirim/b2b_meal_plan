let activityLogCursor = null;
let activityLogsInitialized = false;

const ACTIVITY_MENU_LABELS = {
  auth: "로그인", managementGoals: "경영목표", calendar: "배송 캘린더",
  sales: "온라인 매출", mealCreate: "식단 저장", mealManagement: "식단 관리",
  menuManagement: "메뉴 관리", adminAccounts: "계정 관리",
};

const ACTIVITY_ACTION_LABELS = {
  LOGIN_SUCCESS: "로그인 성공", CREATE: "등록", UPDATE: "수정", DELETE: "삭제",
  PERMANENT_DELETE: "영구삭제", BULK_UPDATE: "일괄 변경", RAW_IMPORT: "RAW 업로드",
  NOTE_UPDATE: "특이사항 변경", SET_ACTIVE_YEAR: "활성 연도 변경",
  CREATE_ACCOUNT: "계정 생성", UPDATE_ACCOUNT: "계정 수정", DELETE_ACCOUNT: "계정 삭제",
  SYSTEM_MAINTENANCE: "관리자 유지보수",
};

function getKstDateText(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function setDefaultActivityLogDates() {
  const to = new Date();
  const from = new Date(to.getTime() - 6 * 24 * 60 * 60 * 1000);
  document.getElementById("activityLogFrom").value = getKstDateText(from);
  document.getElementById("activityLogTo").value = getKstDateText(to);
}

function buildActivityLogParams(includeCursor = false) {
  const params = new URLSearchParams({ limit: "50" });
  for (const [id, key] of [
    ["activityLogFrom", "from"], ["activityLogTo", "to"], ["activityLogActor", "actorId"],
    ["activityLogMenu", "menuKey"], ["activityLogAction", "actionType"],
  ]) {
    const value = document.getElementById(id)?.value || "";
    if (value) params.set(key, value);
  }
  if (includeCursor && activityLogCursor) {
    params.set("cursorMs", String(activityLogCursor.occurredAtMs));
    params.set("cursorId", activityLogCursor.id);
  }
  return params;
}

function formatActivityLogTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(date) : "-";
}

function appendActivityLogRows(logs, replace = false) {
  const tbody = document.getElementById("activityLogList");
  if (replace) tbody.innerHTML = "";
  if (!logs.length && replace) {
    tbody.innerHTML = '<tr><td colspan="6" class="activity-log-empty">조회된 활동 로그가 없습니다.</td></tr>';
    return;
  }
  tbody.insertAdjacentHTML("beforeend", logs.map((log) => `
    <tr>
      <td>${escapeHtml(formatActivityLogTime(log.occurred_at))}</td>
      <td><strong>${escapeHtml(log.actor_name || "")}</strong><small>${escapeHtml(log.actor_id || "")}</small></td>
      <td>${escapeHtml(ACTIVITY_MENU_LABELS[log.menu_key] || log.menu_key || "-")}</td>
      <td><span class="activity-log-badge">${escapeHtml(ACTIVITY_ACTION_LABELS[log.action_type] || log.action_type || "-")}</span></td>
      <td>${escapeHtml(log.target_name || log.target_id || "-")}</td>
      <td>${escapeHtml(log.summary || "-")}</td>
    </tr>`).join(""));
}

async function loadActivityLogUsers() {
  const result = await apiGet("/activity-logs/options");
  const select = document.getElementById("activityLogActor");
  const current = select.value;
  select.innerHTML = '<option value="">전체</option>' + (result.users || []).map((user) =>
    `<option value="${escapeHtml(user.actor_id)}">${escapeHtml(user.actor_name)} (${escapeHtml(user.actor_id)})</option>`
  ).join("");
  select.value = current;
}

async function loadActivityLogs(reset = true) {
  if (!isAdmin()) return;
  const status = document.getElementById("activityLogStatus");
  status.textContent = "조회 중...";
  if (reset) activityLogCursor = null;
  try {
    const result = await apiGet(`/activity-logs?${buildActivityLogParams(!reset)}`);
    appendActivityLogRows(result.logs || [], reset);
    activityLogCursor = result.nextCursor;
    document.getElementById("activityLogMoreButton").hidden = !result.hasMore;
    status.textContent = `최근 ${result.logs?.length || 0}건을 조회했습니다.`;
  } catch (error) {
    console.error("활동 로그 조회 실패:", error);
    status.textContent = "활동 로그를 불러오지 못했습니다.";
  }
}

function loadMoreActivityLogs() {
  if (activityLogCursor) loadActivityLogs(false);
}

function resetActivityLogFilters() {
  setDefaultActivityLogDates();
  document.getElementById("activityLogActor").value = "";
  document.getElementById("activityLogMenu").value = "";
  document.getElementById("activityLogAction").value = "";
  loadActivityLogs(true);
}

async function downloadActivityLogsCsv() {
  if (!isAdmin()) return;
  try {
    const params = buildActivityLogParams(false);
    params.delete("limit");
    const blob = await apiDownload(`/activity-logs/export?${params}`);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `activity-logs-${getKstDateText().replace(/-/g, "")}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    console.error("활동 로그 CSV 다운로드 실패:", error);
    alert("CSV 다운로드에 실패했습니다.");
  }
}

async function initActivityLogsPage() {
  if (!isAdmin()) return;
  if (!activityLogsInitialized) {
    setDefaultActivityLogDates();
    activityLogsInitialized = true;
  }
  try { await loadActivityLogUsers(); } catch (error) { console.warn("활동 로그 사용자 필터 로딩 실패:", error); }
  await loadActivityLogs(true);
}
