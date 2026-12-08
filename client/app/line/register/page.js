"use client";

import {
  Alert,
  Avatar,
  Box,
  Button,
  Center,
  Field,
  Heading,
  HStack,
  Input,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { CheckCircle, MessageCircle, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";

const DRAFT_STORAGE_KEY = "ccare_line_register_draft";
const LINE_LIFF_ID = process.env.NEXT_PUBLIC_LINE_LIFF_ID || "2010763858-RZE20tli";
const LINE_LIFF_URL = `https://liff.line.me/${LINE_LIFF_ID}`;
const LIFF_SDK_URL = "https://static.line-scdn.net/liff/edge/2/sdk.js";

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
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const savedDraft =
      localStorage.getItem(DRAFT_STORAGE_KEY) ||
      sessionStorage.getItem(DRAFT_STORAGE_KEY) ||
      "{}";

    return JSON.parse(savedDraft);
  } catch {
    return {};
  }
}

function writeDraft(draft) {
  if (typeof window === "undefined") {
    return;
  }

  const serializedDraft = JSON.stringify(draft);

  localStorage.setItem(DRAFT_STORAGE_KEY, serializedDraft);
  sessionStorage.setItem(DRAFT_STORAGE_KEY, serializedDraft);
}

function removeDraft() {
  if (typeof window === "undefined") {
    return;
  }

  localStorage.removeItem(DRAFT_STORAGE_KEY);
  sessionStorage.removeItem(DRAFT_STORAGE_KEY);
}

function getRegisterDraftValues() {
  const draft = readDraft();
  const fullName =
    draft.fullName ||
    [draft.firstName, draft.lastName].filter(Boolean).join(" ");

  return {
    citizenId: draft.citizenId || "",
    fullName,
    phoneNumber: draft.phoneNumber || "",
  };
}

function loadLiffSdk() {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  if (window.liff) {
    return Promise.resolve(window.liff);
  }

  return new Promise((resolve, reject) => {
    const existingScript = document.querySelector(`script[src="${LIFF_SDK_URL}"]`);

    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(window.liff));
      existingScript.addEventListener("error", reject);
      return;
    }

    const script = document.createElement("script");
    script.src = LIFF_SDK_URL;
    script.async = true;
    script.onload = () => resolve(window.liff);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

export default function LineRegisterPage() {
  const initialDraft = useMemo(() => getRegisterDraftValues(), []);
  const [lineLoginSessionId, setLineLoginSessionId] = useState("");
  const [lineIdToken, setLineIdToken] = useState("");
  const [profile, setProfile] = useState(null);
  const [citizenId, setCitizenId] = useState(initialDraft.citizenId);
  const [fullName, setFullName] = useState(initialDraft.fullName);
  const [phoneNumber, setPhoneNumber] = useState(initialDraft.phoneNumber);
  const [status, setStatus] = useState("ready");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingLiffProfile, setIsLoadingLiffProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [liffStatus, setLiffStatus] = useState("");

  function getCurrentValues() {
    return {
      citizenId: normalizeDigits(citizenId),
      fullName: normalizeText(fullName),
      phoneNumber: normalizeDigits(phoneNumber),
    };
  }

  function validateValues(values) {
    if (values.citizenId.length !== 13) {
      return "กรุณากรอกเลขบัตรประชาชน 13 หลัก";
    }

    if (!values.fullName) {
      return "กรุณากรอกชื่อ-นามสกุล";
    }

    if (values.phoneNumber.length !== 10) {
      return "กรุณากรอกเบอร์โทรศัพท์ 10 หลัก";
    }

    return "";
  }

  async function submitRegistration({ sessionId = "", idToken = "" }, values) {
    const nameParts = splitFullName(values.fullName);
    const response = await api.registerLineCustomer({
      lineLoginSessionId: sessionId,
      idToken,
      citizenId: values.citizenId,
      firstName: nameParts.firstName,
      lastName: nameParts.lastName,
      phoneNumber: values.phoneNumber,
      email: "",
    });

    removeDraft();
    setResult(response);
    setStatus("success");
  }

  function startLineLogin(values) {
    writeDraft({
      ...values,
      pendingSubmit: true,
    });

    window.location.href = "/api/line/customer/login/start";
  }

  useEffect(() => {
    if (status !== "ready" || lineLoginSessionId) {
      return;
    }

    const currentDraft = readDraft();

    writeDraft({
      ...currentDraft,
      citizenId,
      fullName,
      phoneNumber,
    });
  }, [citizenId, fullName, lineLoginSessionId, phoneNumber, status]);

  useEffect(() => {
    let isMounted = true;

    async function loadLineProfileFromLiff() {
      if (!LINE_LIFF_ID || lineLoginSessionId) {
        return;
      }

      setIsLoadingLiffProfile(true);

      try {
        const liff = await loadLiffSdk();

        if (!liff) {
          return;
        }

        await liff.init({ liffId: LINE_LIFF_ID });

        if (!isMounted) {
          return;
        }

        const isInLineClient = typeof liff.isInClient === "function" && liff.isInClient();
        const isLoggedIn = liff.isLoggedIn();
        setLiffStatus(
          isInLineClient
            ? isLoggedIn
              ? "LINE profile connected"
              : "Opening LINE login"
            : "Open from LIFF/Rich Menu to show LINE profile"
        );

        if (!isLoggedIn) {
          if (isInLineClient) {
            liff.login({ redirectUri: LINE_LIFF_URL });
            return;
          }

          if (isMounted) {
            setProfileNotice("ถ้าเปิดผ่านลิงก์ ngrok โดยตรง จะไม่เห็นรูปโปรไฟล์ LINE ให้เปิดผ่าน Rich Menu หรือ LIFF URL");
          }
          return;
        }

        const [nextProfile, nextIdToken] = await Promise.all([
          liff.getProfile(),
          Promise.resolve(liff.getIDToken()),
        ]);

        if (!isMounted) {
          return;
        }

        setProfile({
          displayName: nextProfile.displayName,
          pictureUrl: nextProfile.pictureUrl,
        });
        setLineIdToken(nextIdToken || "");
        setProfileNotice("");
        setLiffStatus(nextIdToken ? "LINE profile ready" : "LINE profile ready, token missing");
      } catch (liffError) {
        // Opening outside LIFF is allowed; the form falls back to LINE Login.
        if (isMounted) {
          const message =
            liffError instanceof Error && liffError.message
              ? liffError.message
              : "unknown error";

          setProfileNotice("ยังไม่ได้รับข้อมูลโปรไฟล์จาก LINE แต่ยังสามารถส่งข้อมูลเพื่อยืนยันผ่าน LINE Login ได้");
          setLiffStatus(`LIFF profile unavailable: ${message}`);
        }
      } finally {
        if (isMounted) {
          setIsLoadingLiffProfile(false);
        }
      }
    }

    loadLineProfileFromLiff();

    return () => {
      isMounted = false;
    };
  }, [lineLoginSessionId]);

  useEffect(() => {
    let isMounted = true;

    async function loadLineLoginSession() {
      try {
        const params = new URLSearchParams(window.location.search);
        const sessionId = params.get("lineLoginSession") || "";
        const callbackError = params.get("error") || "";

        if (callbackError) {
          setError("เชื่อมต่อ LINE ไม่สำเร็จ กรุณาลองส่งข้อมูลอีกครั้ง");
          setStatus("ready");
          return;
        }

        if (!sessionId) {
          return;
        }

        setStatus("loading");
        const response = await api.lineLoginSession(sessionId);

        if (!isMounted) {
          return;
        }

        setLineLoginSessionId(sessionId);
        setProfile(response.lineProfile);
        setError("");
        setStatus("ready");

        if (response.registrationResult) {
          removeDraft();
          setResult(response.registrationResult);
          setStatus("success");
          return;
        }

        const currentDraft = readDraft();
        const pendingValues = {
          citizenId: normalizeDigits(currentDraft.citizenId),
          fullName: normalizeText(currentDraft.fullName),
          phoneNumber: normalizeDigits(currentDraft.phoneNumber),
        };

        if (currentDraft.pendingSubmit && !validateValues(pendingValues)) {
          setIsSubmitting(true);
          try {
            await submitRegistration({ sessionId }, pendingValues);
          } finally {
            setIsSubmitting(false);
          }
        } else if (!currentDraft.pendingSubmit) {
          setError("เชื่อมต่อ LINE แล้ว กรุณาตรวจข้อมูลแล้วกดส่งข้อมูลอีกครั้ง");
        }
      } catch (loadError) {
        if (!isMounted) {
          return;
        }

        setError(
          loadError instanceof ApiError
            ? loadError.message
            : "ไม่สามารถเชื่อมต่อ LINE ได้ กรุณาลองใหม่อีกครั้ง"
        );
        setStatus("ready");
      }
    }

    loadLineLoginSession();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setResult(null);

    const values = getCurrentValues();
    const validationError = validateValues(values);

    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);

    try {
      if (!lineLoginSessionId) {
        startLineLogin(values);
        return;
      }

      if (lineIdToken) {
        await submitRegistration({ idToken: lineIdToken }, values);
        return;
      }

      await submitRegistration({ sessionId: lineLoginSessionId }, values);
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        setError(
          submitError.status === 401
            ? "ยืนยันตัวตน LINE ไม่สำเร็จ กรุณาลองส่งข้อมูลอีกครั้ง"
            : submitError.status === 404
              ? "ไม่พบข้อมูลลูกค้าตามเลขบัตรประชาชนนี้"
              : submitError.message
        );
      } else {
        setError("ไม่สามารถส่งข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function goBackToLine() {
    window.location.href = "https://line.me/R/";
  }

  return (
    <Center minH="100vh" bg="gray.50" px="4" py="8">
      <Box
        w="100%"
        maxW="460px"
        bg="white"
        borderWidth="1px"
        borderColor="gray.200"
        rounded="lg"
        boxShadow="sm"
        overflow="hidden"
      >
        <Box bg="green.600" color="white" px="6" py="5">
          <HStack gap="3" align="start">
            <MessageCircle size={28} />
            <Box>
              <Heading size="xl">ยืนยันตัวตน LINE</Heading>
              <Text fontSize="sm" opacity="0.9" mt="1">
                กรอกข้อมูลแล้วกดส่ง ระบบจะเชื่อมต่อ LINE ให้อัตโนมัติ
              </Text>
            </Box>
          </HStack>
        </Box>

        <Box px="6" py="6">
          {status === "loading" ? (
            <VStack gap="4" py="10">
              <Spinner color="green.600" size="lg" />
              <Text color="gray.600">กำลังตรวจสอบข้อมูล LINE</Text>
            </VStack>
          ) : null}

          {status === "success" ? (
            <VStack align="stretch" gap="5">
              <Alert.Root status="success">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>
                    {result?.alreadyRegistered
                      ? "บัญชีนี้ลงทะเบียนไว้แล้ว"
                      : "ลงทะเบียนสำเร็จ"}
                  </Alert.Title>
                  <Alert.Description>
                    กลับไปที่ LINE แล้วเลือกเมนูติดต่อเจ้าหน้าที่ได้เลย
                  </Alert.Description>
                </Alert.Content>
              </Alert.Root>

              <Box borderWidth="1px" borderColor="gray.200" rounded="md" p="4">
                <Text fontWeight="semibold">บัญชี LINE</Text>
                <Text color="gray.700">
                  {result?.customer?.displayName || profile?.displayName || "-"}
                </Text>
              </Box>

              <Button colorPalette="green" onClick={goBackToLine}>
                กลับไปหน้าแชท LINE
              </Button>
            </VStack>
          ) : null}

          {status === "ready" ? (
            <Box
              as="form"
              action="/api/line/customer/login/start"
              method="GET"
              onSubmit={handleSubmit}
            >
              <VStack align="stretch" gap="5">
                {profile ? (
                  <HStack borderWidth="1px" borderColor="green.200" rounded="md" p="3" gap="3" bg="green.50">
                    <Avatar.Root size="sm">
                      <Avatar.Image src={profile?.pictureUrl || ""} />
                      <Avatar.Fallback name={profile?.displayName || "LINE User"} />
                    </Avatar.Root>
                    <Box minW="0" flex="1">
                      <Text fontSize="sm" fontWeight="700" color="green.800" truncate>
                        เชื่อมต่อ LINE แล้ว
                      </Text>
                      <Text fontSize="sm" color="green.700" truncate>
                        {profile?.displayName || "LINE User"}
                      </Text>
                    </Box>
                    <ShieldCheck size={18} color="#15803d" />
                  </HStack>
                ) : isLoadingLiffProfile ? (
                  <HStack borderWidth="1px" borderColor="gray.200" rounded="md" p="3" gap="3" bg="gray.50">
                    <Spinner size="sm" color="green.600" />
                    <Text fontSize="sm" color="gray.600">
                      กำลังดึงข้อมูลโปรไฟล์ LINE
                    </Text>
                  </HStack>
                ) : null}

                {!profile && liffStatus ? (
                  <Text fontSize="xs" color="gray.500" textAlign="center">
                    {liffStatus}
                  </Text>
                ) : null}

                {!profile && profileNotice ? (
                  <Alert.Root status="info">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>{profileNotice}</Alert.Title>
                    </Alert.Content>
                  </Alert.Root>
                ) : null}

                {error ? (
                  <Alert.Root status="error">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>{error}</Alert.Title>
                    </Alert.Content>
                  </Alert.Root>
                ) : null}

                <Field.Root required>
                  <Field.Label>เลขบัตรประชาชน</Field.Label>
                  <Input
                    name="citizenId"
                    inputMode="numeric"
                    maxLength={13}
                    placeholder="กรอกเลข 13 หลัก"
                    value={citizenId}
                    onChange={(event) =>
                      setCitizenId(normalizeDigits(event.target.value).slice(0, 13))
                    }
                    disabled={isSubmitting}
                  />
                </Field.Root>

                <Field.Root required>
                  <Field.Label>ชื่อ-นามสกุล</Field.Label>
                  <Input
                    name="fullName"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="กรอกชื่อและนามสกุล"
                    autoComplete="name"
                    disabled={isSubmitting}
                  />
                </Field.Root>

                <Field.Root required>
                  <Field.Label>เบอร์โทรศัพท์</Field.Label>
                  <Input
                    name="phoneNumber"
                    inputMode="tel"
                    maxLength={10}
                    placeholder="เช่น 0812345678"
                    value={phoneNumber}
                    onChange={(event) =>
                      setPhoneNumber(normalizeDigits(event.target.value).slice(0, 10))
                    }
                    disabled={isSubmitting}
                  />
                </Field.Root>

                <Button
                  type="submit"
                  colorPalette="green"
                  size="lg"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  <CheckCircle size={18} />
                  ส่งข้อมูล
                </Button>

                {!lineLoginSessionId && !lineIdToken ? (
                  <Text fontSize="xs" color="gray.500" textAlign="center">
                    หลังจากกดส่ง ระบบจะเปิด LINE เพื่อยืนยันบัญชี แล้วกลับมาลงทะเบียนให้อัตโนมัติ
                  </Text>
                ) : null}
              </VStack>
            </Box>
          ) : null}
        </Box>
      </Box>
    </Center>
  );
}
