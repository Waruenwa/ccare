const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function getStoredToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return sessionStorage.getItem("ccare_access_token");
}

export function setStoredToken(token) {
  if (typeof window === "undefined") {
    return;
  }

  sessionStorage.setItem("ccare_access_token", token);
}

export function clearStoredToken() {
  if (typeof window === "undefined") {
    return;
  }

  sessionStorage.removeItem("ccare_access_token");
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    return null;
  }

  return response.json();
}

export async function apiRequest(path, options = {}) {
  const token = options.token ?? getStoredToken();
  const headers = {
    Accept: "application/json",
    ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body instanceof FormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await parseResponse(response);

  if (response.status === 401) {
    clearStoredToken();
    options.onUnauthorized?.();
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error || "ไม่สามารถเชื่อมต่อระบบได้",
      data
    );
  }

  return data;
}

export const api = {
  chatWork(options) { return apiRequest('/api/chat/work', options); },
  chatConversations(params, options) {
    return apiRequest(`/api/chat/conversations?${new URLSearchParams(params)}`, options);
  },
  chatLegacyThreads(page, options) {
    return apiRequest(`/api/chat/legacy/threads?page=${encodeURIComponent(page)}`, options);
  },
  chatLegacyThreadMessages(id, before, options) {
    return apiRequest(`/api/chat/legacy/threads/${encodeURIComponent(id)}/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`, options);
  },
  chatMessages(id, before, options) {
    return apiRequest(`/api/chat/conversations/${encodeURIComponent(id)}/messages${before ? `?before=${encodeURIComponent(before)}` : ''}`, options);
  },
  chatLegacy(id, before, options) {
    return apiRequest(`/api/chat/conversations/${encodeURIComponent(id)}/legacy${before ? `?before=${encodeURIComponent(before)}` : ''}`, options);
  },
  chatAction(id, action, body = {}, options) {
    return apiRequest(`/api/chat/conversations/${encodeURIComponent(id)}/${action}`, { ...options, method: 'POST', body });
  },
  chatUpload(id, files, options) {
    const form = new FormData();
    for (const file of files) form.append('image', file);
    return apiRequest(`/api/chat/conversations/${encodeURIComponent(id)}/uploads`, { ...options, method: 'POST', body: form });
  },
  armaThreads(page = 1, options) {
    return apiRequest(`/api/arma/threads?page=${encodeURIComponent(page)}`, options);
  },
  armaMessages(threadId, before, options) {
    const query = before ? `?before=${encodeURIComponent(before)}` : "";
    return apiRequest(`/api/arma/threads/${encodeURIComponent(threadId)}/messages${query}`, options);
  },
  login(credentials) {
    return apiRequest("/api/auth/login", {
      method: "POST",
      body: credentials,
      token: null,
    });
  },
  me(options) {
    return apiRequest("/api/auth/me", options);
  },
  conversations(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/line/conversations${query ? `?${query}` : ""}`, options);
  },
  customers(options) {
    return apiRequest("/api/line/customers", options);
  },
  customerSearch(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/line/customer-search${query ? `?${query}` : ""}`, options);
  },
  dashboard(options) {
    return apiRequest("/api/line/dashboard", options);
  },
  shiftTemplates(options) {
    return apiRequest("/api/shift-templates", options);
  },
  schedules(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/schedules${query ? `?${query}` : ""}`, options);
  },
  mySchedules(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/schedules/me${query ? `?${query}` : ""}`, options);
  },
  createSchedule(payload, options) {
    return apiRequest("/api/schedules", {
      ...options,
      method: "POST",
      body: payload,
    });
  },
  updateSchedule(id, payload, options) {
    return apiRequest(`/api/schedules/${encodeURIComponent(id)}`, {
      ...options,
      method: "PATCH",
      body: payload,
    });
  },
  scheduleWeek(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/schedule-week${query ? `?${query}` : ""}`, options);
  },
  approveScheduleWeek(weekStart, options = {}) {
    const { employeeIdentifiers, ...requestOptions } = options;

    return apiRequest("/api/schedule-week/approve", {
      ...requestOptions,
      method: "POST",
      body: { weekStart, employeeIdentifiers },
    });
  },
  copyPreviousWeek(targetWeekStart, options) {
    return apiRequest("/api/schedules/copy-previous-week", {
      ...options,
      method: "POST",
      body: { targetWeekStart },
    });
  },
  availability(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/availability${query ? `?${query}` : ""}`, options);
  },
  myAvailability(options) {
    return apiRequest("/api/availability/me", options);
  },
  updateMyAvailability(status, options) {
    return apiRequest("/api/availability/me", {
      ...options,
      method: "PATCH",
      body: { status },
    });
  },
  coverage(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/supervisor/coverage${query ? `?${query}` : ""}`, options);
  },
  messages(lineUserId, options = {}) {
    const searchParams = new URLSearchParams();

    if (options.conversationId) {
      searchParams.set("conversationId", options.conversationId);
    }

    const query = searchParams.toString();
    return apiRequest(
      `/api/line/conversations/${encodeURIComponent(lineUserId)}/messages${query ? `?${query}` : ""}`,
      options
    );
  },
  assign(lineUserId, options) {
    return apiRequest(
      `/api/line/conversations/${encodeURIComponent(lineUserId)}/assign`,
      {
        ...options,
        method: "POST",
      }
    );
  },
  transferToCollector(lineUserId, payload, options) {
    return apiRequest(
      `/api/line/conversations/${encodeURIComponent(lineUserId)}/transfer-to-collector`,
      {
        ...options,
        method: "POST",
        body: payload,
      }
    );
  },
  updateStatus(lineUserId, status, options) {
    return apiRequest(
      `/api/line/conversations/${encodeURIComponent(lineUserId)}/status`,
      {
        ...options,
        method: "PATCH",
        body: { status },
      }
    );
  },
  sendMessage(lineUserId, message, options) {
    const { clientMessageId, ...requestOptions } = options || {};
    return apiRequest(
      `/api/line/conversations/${encodeURIComponent(lineUserId)}/messages`,
      {
        ...requestOptions,
        method: "POST",
        body: { message, clientMessageId },
      }
    );
  },
  collectorCases(params = {}, options) {
    const searchParams = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
      if (value) {
        searchParams.set(key, value);
      }
    });

    const query = searchParams.toString();
    return apiRequest(`/api/collector/cases${query ? `?${query}` : ""}`, options);
  },
  updateCollectorCase(conversationId, payload, options) {
    return apiRequest(`/api/collector/cases/${encodeURIComponent(conversationId)}`, {
      ...options,
      method: "PATCH",
      body: payload,
    });
  },
  registerLineCustomer(payload) {
    return apiRequest("/api/line/customer/register", {
      method: "POST",
      body: payload,
      token: null,
    });
  },
  lineLoginSession(sessionId) {
    return apiRequest(
      `/api/line/customer/login/session/${encodeURIComponent(sessionId)}`,
      {
        token: null,
      }
    );
  },
};
