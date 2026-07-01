const DEFAULT_API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';

let runtimeBaseUrl = DEFAULT_API_BASE_URL;
let runtimeAuthToken = null;

export function getApiBaseUrl() {
  return runtimeBaseUrl;
}

export function setApiBaseUrl(value) {
  runtimeBaseUrl = (value || DEFAULT_API_BASE_URL).replace(/\/$/, '');
}

export function setAuthToken(token) {
  runtimeAuthToken = token;
}

async function request(path, options = {}) {
  let response;

  // Inject auth token header
  if (runtimeAuthToken) {
    options.headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${runtimeAuthToken}`,
    };
  }

  try {
    response = await fetch(`${runtimeBaseUrl}${path}`, options);
  } catch {
    throw new Error('Connection unavailable.');
  }

  const contentType = response.headers.get('content-type') || '';
  let data = null;

  try {
    data = contentType.includes('application/json')
      ? await response.json()
      : { message: await response.text() };
  } catch {
    data = { message: 'Unreadable server response.' };
  }

  if (!response.ok) {
    const detail = data?.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((item) => item.msg || item.message || 'Validation error').join(' · ')
          : data?.error || data?.signal || data?.message || 'Request failed.';

    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function healthCheck() {
  return request('/api/v1/');
}

export async function uploadFile(projectId, file) {
  const formData = new FormData();
  formData.append('file', file);

  return request(`/api/v1/data/upload/${projectId}`, {
    method: 'POST',
    body: formData,
  });
}

export async function processFile(projectId, payload) {
  return request(`/api/v1/data/process/${projectId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function pushIndex(projectId, doReset = true) {
  return request(`/api/v1/nlp/index/push/${projectId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ do_reset: doReset }),
  });
}

export async function getIndexInfo(projectId) {
  return request(`/api/v1/nlp/index/info/${projectId}`);
}

export async function agentChat({ query, projectId, threadId }) {
  return request('/api/v1/agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      project_id: projectId,
      thread_id: threadId,
    }),
  });
}

export async function resumeAgent(threadId, approve) {
  return request('/api/v1/agent/resume', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ thread_id: threadId, approve }),
  });
}
