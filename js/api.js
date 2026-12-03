const API_URL = "https://b2b-meal-api.wispy-river-05a7.workers.dev";

function getApiSessionToken() {
  const token = sessionStorage.getItem("managementGoalsToken") || "";
  const expiresAt = Date.parse(
    sessionStorage.getItem("managementGoalsTokenExpiresAt") || "",
  );
  return token && Number.isFinite(expiresAt) && expiresAt > Date.now()
    ? token
    : "";
}

function createAuthenticatedApiHeaders(headers = {}) {
  const result = new Headers(headers);
  const token = getApiSessionToken();
  if (token) result.set("Authorization", `Bearer ${token}`);
  return result;
}

async function apiGet(path = "") {
  const response = await fetch(`${API_URL}${path}`, {
    headers: createAuthenticatedApiHeaders(),
  });
  if (!response.ok) {
    const error = new Error(`GET 실패: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function apiPost(path = "", body = {}, options = {}) {
  const url = `${API_URL}${path}`;

  console.log("[API POST 요청]", {
    url,
    path,
    body,
  });

  const response = await fetch(url, {
    method: "POST",
    headers: createAuthenticatedApiHeaders({
      ...(options.headers || {}),
      "Content-Type": "application/json",
    }),
    body: JSON.stringify(body),
  });

  const responseText = await response.text();

  console.log("[API POST 응답]", {
    url,
    status: response.status,
    ok: response.ok,
    responseText,
  });

  if (!response.ok) {
    const error = new Error(
      `POST ${path} 실패 / 상태코드: ${response.status} / 응답: ${responseText}`
    );
    error.status = response.status;
    throw error;
  }

  if (!responseText) {
    return {};
  }

  try {
    return JSON.parse(responseText);
  } catch (e) {
    return {
      message: responseText,
    };
  }
}

async function apiDownload(path = "") {
  const response = await fetch(`${API_URL}${path}`, {
    headers: createAuthenticatedApiHeaders(),
  });
  if (!response.ok) {
    const error = new Error(`다운로드 실패: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.blob();
}

async function apiDelete(path = "") {
  const response = await fetch(`${API_URL}${path}`, {
    method: "DELETE",
    headers: createAuthenticatedApiHeaders(),
  });
  if (!response.ok) {
    const error = new Error(`DELETE 실패: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json().catch(() => ({}));
}

async function apiAuthGet(path = "") {
  const response = await fetch(`${API_URL}${path}`, {
    headers: createAuthenticatedApiHeaders(),
  });
  if (!response.ok) throw new Error(`GET 실패: ${response.status}`);
  return response.json();
}

async function apiAuthPost(path = "", body = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: createAuthenticatedApiHeaders({
      "Content-Type": "application/json",
    }),
    body: JSON.stringify(body),
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `POST ${path} 실패 / 상태코드: ${response.status} / 응답: ${responseText}`
    );
  }
  if (!responseText) return {};
  try {
    return JSON.parse(responseText);
  } catch (e) {
    return { message: responseText };
  }
}

async function apiAuthDelete(path = "") {
  const response = await fetch(`${API_URL}${path}`, {
    method: "DELETE",
    headers: createAuthenticatedApiHeaders(),
  });
  if (!response.ok) throw new Error(`DELETE 실패: ${response.status}`);
  return response.json().catch(() => ({}));
}
