function inferApiBaseUrl() {
  if (window.CCARE_LINE_API_BASE_URL) {
    return window.CCARE_LINE_API_BASE_URL.replace(/\/$/, "");
  }

  if (window.location.port === "4001") {
    return "";
  }

  if (window.location.hostname.includes("-3001.")) {
    return `${window.location.protocol}//${window.location.hostname.replace(
      "-3001.",
      "-4001."
    )}`;
  }

  return "http://localhost:4001";
}

let apiBaseUrl = inferApiBaseUrl();
const rawFallbackApiBaseUrl = String(
  window.CCARE_LINE_API_FALLBACK_BASE_URL || ""
);
const hasFallbackApiBaseUrl = Boolean(rawFallbackApiBaseUrl);
const fallbackApiBaseUrl =
  rawFallbackApiBaseUrl === "/" ? "" : rawFallbackApiBaseUrl.replace(/\/$/, "");
const draftKey = "ccare_real_line_register_draft";
const liffId = window.CCARE_LIFF_ID || "";

const elements = {
  healthStatus: document.querySelector("#healthStatus"),
  loadingState: document.querySelector("#loadingState"),
  successState: document.querySelector("#successState"),
  messagePanel: document.querySelector("#messagePanel"),
  profilePanel: document.querySelector("#profilePanel"),
  profileImage: document.querySelector("#profileImage"),
  profileName: document.querySelector("#profileName"),
  profileSubtext: document.querySelector("#profileSubtext"),
  registerForm: document.querySelector("#registerForm"),
  citizenId: document.querySelector("#citizenId"),
  fullName: document.querySelector("#fullName"),
  phoneNumber: document.querySelector("#phoneNumber"),
  submitButton: document.querySelector("#submitButton"),
  resultOutput: document.querySelector("#resultOutput"),
  lastAction: document.querySelector("#lastAction"),
};

let lineLoginSessionId = "";
let lineIdToken = "";
let lineProfile = null;

function pretty(value) {
  if (typeof value === "string") {
    return value;
  }

  if (value?.error) {
    return value.error;
  }

  return "";
}

function setResult(label, value, type = "info") {
  elements.messagePanel.hidden = false;
  elements.messagePanel.className = `alert ${type}`;
  elements.lastAction.textContent = label;
  elements.resultOutput.textContent = pretty(value);
}

function clearResult() {
  elements.messagePanel.hidden = true;
  elements.lastAction.textContent = "";
  elements.resultOutput.textContent = "";
}

function setLoading(isLoading) {
  elements.loadingState.hidden = !isLoading;
  elements.registerForm.hidden = isLoading;
}

function setSuccess(data) {
  elements.successState.hidden = false;
  elements.registerForm.hidden = true;
  clearResult();

  if (data?.customer?.displayName) {
    renderProfile({
      displayName: data.customer.displayName,
      pictureUrl: lineProfile?.pictureUrl,
    });
  }
}

function normalizeDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function splitFullName(fullName) {
  const parts = normalizeText(fullName).split(" ").filter(Boolean);

  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" "),
  };
}

function readDraft() {
  try {
    return JSON.parse(localStorage.getItem(draftKey) || "{}");
  } catch (_error) {
    return {};
  }
}

function writeDraft(draft) {
  localStorage.setItem(draftKey, JSON.stringify(draft));
}

function clearDraft() {
  localStorage.removeItem(draftKey);
}

function getFormValues() {
  return {
    citizenId: normalizeDigits(elements.citizenId.value),
    fullName: normalizeText(elements.fullName.value),
    phoneNumber: normalizeDigits(elements.phoneNumber.value),
  };
}

function setFormValues(values) {
  elements.citizenId.value = values.citizenId || "";
  elements.fullName.value = values.fullName || "";
  elements.phoneNumber.value = values.phoneNumber || "";
}

function validate(values) {
  if (!/^\d{13}$/.test(values.citizenId)) {
    return "กรุณากรอกเลขบัตรประชาชน 13 หลัก";
  }

  if (!values.fullName) {
    return "กรุณากรอกชื่อ-นามสกุล";
  }

  if (!/^\d{10}$/.test(values.phoneNumber)) {
    return "กรุณากรอกเบอร์โทรศัพท์ 10 หลัก";
  }

  return "";
}

async function request(path, options = {}) {
  const fetchJson = async (baseUrl) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || "GET",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(data?.error || `Request failed with ${response.status}`);
    }

    return data;
  };

  try {
    return await fetchJson(apiBaseUrl);
  } catch (error) {
    if (!hasFallbackApiBaseUrl || fallbackApiBaseUrl === apiBaseUrl) {
      throw error;
    }

    const data = await fetchJson(fallbackApiBaseUrl);
    apiBaseUrl = fallbackApiBaseUrl;
    return data;
  }
}

function startLineLogin(values) {
  writeDraft({
    ...values,
    pendingSubmit: true,
  });

  const params = new URLSearchParams({
    citizenId: values.citizenId,
    fullName: values.fullName,
    phoneNumber: values.phoneNumber,
  });

  window.location.href = `${apiBaseUrl}/api/line/customer/login/start?${params.toString()}`;
}

async function submitRegistration(values) {
  const nameParts = splitFullName(values.fullName);

  return request("/api/line/customer/register", {
    method: "POST",
    body: {
      lineLoginSessionId,
      idToken: lineIdToken,
      citizenId: values.citizenId,
      firstName: nameParts.firstName,
      lastName: nameParts.lastName,
      phoneNumber: values.phoneNumber,
      email: "",
    },
  });
}

function renderProfile(profile) {
  lineProfile = profile;
  elements.profilePanel.hidden = false;
  elements.profileName.textContent = profile?.displayName || "LINE User";
  elements.profileSubtext.textContent = lineLoginSessionId
    ? "เชื่อมต่อ LINE แล้ว"
    : "บัญชี LINE พร้อมใช้งาน";

  if (profile?.pictureUrl) {
    elements.profileImage.src = profile.pictureUrl;
    elements.profileImage.hidden = false;
  } else {
    elements.profileImage.hidden = true;
  }
}

async function loadLineProfileFromLiff() {
  if (!liffId || lineLoginSessionId) {
    return;
  }

  if (!window.liff) {
    elements.healthStatus.textContent =
      "โหลด LIFF SDK ไม่ได้ ระบบจะใช้ LINE Login หลังจากกดส่ง";
    return;
  }

  try {
    elements.healthStatus.textContent = "กำลังเชื่อมต่อ LIFF profile";
    await window.liff.init({ liffId });

    const isInLineClient =
      typeof window.liff.isInClient === "function" && window.liff.isInClient();

    if (!window.liff.isLoggedIn()) {
      if (isInLineClient) {
        elements.healthStatus.textContent = "กำลังเปิด LINE Login ผ่าน LIFF";
        window.liff.login({
          redirectUri: `https://liff.line.me/${liffId}`,
        });
        return;
      }

      elements.healthStatus.textContent =
        "เปิดผ่านลิงก์ LIFF หรือกดปุ่มส่งเพื่อเชื่อมต่อ LINE Login";
      return;
    }

    const profile = await window.liff.getProfile();
    lineIdToken = window.liff.getIDToken() || "";

    renderProfile({
      displayName: profile.displayName,
      pictureUrl: profile.pictureUrl,
    });
    elements.healthStatus.textContent = lineIdToken
      ? "เชื่อมต่อ LINE profile แล้ว"
      : "เชื่อมต่อ LINE profile แล้ว แต่ยังไม่ได้รับ id token";
  } catch (_error) {
    elements.healthStatus.textContent =
      "LIFF profile ใช้งานไม่ได้ กดส่งเพื่อเชื่อมต่อผ่าน LINE Login";
  }
}

async function loadLineLoginSession() {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get("lineLoginSession") || "";
  const error = params.get("error") || "";

  if (error) {
    setResult("เชื่อมต่อ LINE ไม่สำเร็จ", { error }, "error");
    return;
  }

  if (!sessionId) {
    return;
  }

  lineLoginSessionId = sessionId;
  setLoading(true);
  const data = await request(
    `/api/line/customer/login/session/${encodeURIComponent(sessionId)}`
  );
  setLoading(false);

  renderProfile(data.lineProfile);

  if (data.registrationResult) {
    clearDraft();
    elements.submitButton.textContent = "Verified";
    setSuccess(data.registrationResult);
    return;
  }

  const draft = readDraft();

  if (draft.citizenId || draft.fullName || draft.phoneNumber) {
    setFormValues(draft);
  }

  if (draft.pendingSubmit) {
    const values = getFormValues();
    const validationError = validate(values);

    if (!validationError) {
      elements.submitButton.disabled = true;

      try {
        const registration = await submitRegistration(values);
        clearDraft();
        setSuccess(registration);
        return;
      } finally {
        elements.submitButton.disabled = false;
      }
    }
  }

  elements.submitButton.textContent = "ส่งข้อมูล";
}

async function checkHealth() {
  try {
    await request("/health");
    elements.healthStatus.textContent =
      "หลังจากกดส่ง ระบบจะเปิด LINE เพื่อยืนยันบัญชี แล้วกลับมาลงทะเบียนให้อัตโนมัติ";
  } catch (error) {
    elements.healthStatus.textContent = "ระบบยืนยันตัวตนยังไม่พร้อมใช้งาน";
    setResult("ไม่สามารถเชื่อมต่อระบบได้", { error: error.message }, "error");
  }
}

elements.registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const values = getFormValues();
  const validationError = validate(values);

  if (validationError) {
    setResult("ข้อมูลไม่ครบ", { error: validationError }, "error");
    return;
  }

  try {
    clearResult();
    elements.submitButton.disabled = true;

    if (!lineLoginSessionId && !lineIdToken) {
      startLineLogin(values);
      return;
    }

    const data = await submitRegistration(values);
    clearDraft();
    setSuccess(data);
  } catch (error) {
    setResult("ยืนยันตัวตนไม่สำเร็จ", { error: error.message }, "error");
  } finally {
    elements.submitButton.disabled = false;
  }
});

setFormValues(readDraft());
checkHealth();
loadLineProfileFromLiff();
loadLineLoginSession().catch((error) => {
  setLoading(false);
  setResult("เชื่อมต่อ LINE ไม่สำเร็จ", { error: error.message }, "error");
});
