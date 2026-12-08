"use client";

import { Box, Center, Flex, Heading, Text, VStack } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";
import { Alert, Button, ConfigProvider, Form, Input } from "antd";
import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { getRoleHomePath, getSafeRoleRedirectPath } from "@/lib/roles";

const FORM_THEME = {
  token: {
    colorPrimary: "#305553",
    colorInfo: "#305553",
    colorError: "#D7193F",
    borderRadius: 10,
    controlHeight: 48,
    fontFamily: "inherit",
  },
};

const MIN_LOGIN_LOADING_MS = 3000;

const spin = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function Spinload() {
  return (
    <Flex
      role="status"
      aria-live="polite"
      position="fixed"
      top="0"
      left="0"
      width="100vw"
      height="100vh"
      alignItems="center"
      justifyContent="center"
      bg="rgba(9, 32, 31, 0.46)"
      backdropFilter="blur(5px)"
      zIndex="9999"
    >
      <VStack gap="4">
        <Box
          position="relative"
          width="56px"
          height="56px"
          display="grid"
          animation={`${spin} 4s linear infinite`}
          filter="drop-shadow(0 12px 28px rgba(0, 0, 0, 0.26))"
          aria-hidden="true"
        >
          <Box
            as="span"
            position="absolute"
            top="0"
            left="0"
            width="100%"
            height="100%"
            border="10px solid"
            borderRadius="50%"
            borderColor="#305553 #305553 transparent transparent"
            animation={`${spin} 1s linear infinite`}
          />

          <Box
            as="span"
            position="absolute"
            top="0"
            left="0"
            width="100%"
            height="100%"
            border="9px solid"
            borderRadius="50%"
            borderColor="transparent transparent #A8C7C3 #A8C7C3"
            animation={`${spin} 1s linear infinite reverse`}
          />
        </Box>

        <Text color="white" fontSize="sm" fontWeight="700">
          กำลังเข้าสู่ระบบ...
        </Text>
      </VStack>
    </Flex>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: isAuthLoading, login, user } = useAuth();
  const [form] = Form.useForm();
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated) {
      router.replace(getRoleHomePath(user));
    }
  }, [isAuthenticated, isAuthLoading, router, user]);

  async function handleLogin(values) {
    if (isLoading) {
      return;
    }

    setError("");
    setIsLoading(true);

    const minimumLoading = wait(MIN_LOGIN_LOADING_MS);
    const { EUserName, UserPassWord } = values;

    try {
      const currentUser = await login({ EUserName, UserPassWord });
      await minimumLoading;
      form.setFieldValue("UserPassWord", "");
      const nextPath = new URLSearchParams(window.location.search).get("next");
      router.replace(getSafeRoleRedirectPath(currentUser, nextPath || getRoleHomePath(currentUser)));
    } catch {
      await minimumLoading;
      setError(
        "เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบชื่อผู้ใช้งานและรหัสผ่านอีกครั้ง",
      );
      setIsLoading(false);
    }
  }

  return (
    <Center
      minH="100vh"
      bg="#305553"
      px={{ base: "5", md: "8" }}
      py={{ base: "8", md: "12" }}
      position="relative"
      overflow="hidden"
    >
      {isLoading ? <Spinload /> : null}

      <Box
        position="absolute"
        inset="0"
        bg="linear-gradient(135deg, #244846 0%, #305553 46%, #173a39 100%)"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        top={{ base: "-90px", md: "-150px" }}
        left={{ base: "-120px", md: "-180px" }}
        w={{ base: "320px", md: "560px" }}
        h={{ base: "300px", md: "520px" }}
        bg="rgba(104, 151, 144, 0.18)"
        borderRadius="28%"
        filter="blur(34px)"
        transform="rotate(-18deg)"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        top={{ base: "18%", md: "8%" }}
        right={{ base: "-130px", md: "-210px" }}
        w={{ base: "320px", md: "620px" }}
        h={{ base: "220px", md: "380px" }}
        bg="rgba(18, 55, 53, 0.34)"
        borderRadius="22%"
        filter="blur(28px)"
        transform="rotate(28deg)"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        bottom={{ base: "-130px", md: "-190px" }}
        left={{ base: "10%", md: "18%" }}
        w={{ base: "360px", md: "680px" }}
        h={{ base: "260px", md: "440px" }}
        bg="rgba(35, 74, 71, 0.46)"
        borderRadius="24%"
        filter="blur(42px)"
        transform="rotate(12deg)"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        top={{ base: "-82px", md: "-120px" }}
        right={{ base: "-72px", md: "-92px" }}
        w={{ base: "180px", md: "310px" }}
        h={{ base: "180px", md: "310px" }}
        border="1px solid rgba(255,255,255,0.28)"
        transform="rotate(18deg)"
        opacity="0.82"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        bottom={{ base: "-72px", md: "-118px" }}
        left={{ base: "-84px", md: "-124px" }}
        w={{ base: "190px", md: "340px" }}
        h={{ base: "190px", md: "340px" }}
        border="1px solid rgba(255,255,255,0.24)"
        transform="rotate(-14deg)"
        opacity="0.8"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        inset="0"
        bgImage="radial-gradient(rgba(255,255,255,0.16) 0.55px, transparent 0.55px)"
        bgSize="7px 7px"
        opacity="0.075"
        mixBlendMode="soft-light"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        inset="0"
        bg="radial-gradient(circle at center, rgba(48,85,83,0) 46%, rgba(10,30,29,0.24) 78%, rgba(7,22,21,0.48) 100%)"
        pointerEvents="none"
      />

      <Box
        w="100%"
        maxW="440px"
        bg="white"
        borderWidth="1px"
        borderColor="rgba(255,255,255,0.45)"
        borderRadius="2xl"
        boxShadow="0 24px 80px rgba(0,0,0,0.28)"
        p={{ base: "5", md: "6" }}
        position="relative"
        zIndex="1"
      >
        <VStack align="stretch" gap={{ base: "5", md: "6" }}>
          <VStack gap="3" textAlign="center">
            <Flex
              align="center"
              justify="center"
              mx="auto"
              h="64px"
              role="img"
              aria-label="CCARE"
            >
              <Text as="span" color="#F28C28" fontSize="3xl" fontWeight="900" lineHeight="1">
                CC
              </Text>
              <Text as="span" color="#305553" fontSize="3xl" fontWeight="900" lineHeight="1">
                ARE
              </Text>
            </Flex>
            <Box>
              <Heading size={{ base: "xl", md: "2xl" }} color="#1F2F2E">
                ระบบ Call Center
              </Heading>
              <Text mt="2" color="#657270" fontSize={{ base: "sm", md: "md" }}>
                เข้าสู่ระบบสำหรับพนักงาน
              </Text>
            </Box>
          </VStack>

          <Box className="login-ant-form">
            <ConfigProvider theme={FORM_THEME}>
              <Form
                form={form}
                layout="vertical"
                onFinish={handleLogin}
                onValuesChange={() => {
                  if (error) {
                    setError("");
                  }
                }}
                requiredMark={false}
                disabled={isLoading}
              >
                <Form.Item
                  label="ชื่อผู้ใช้งาน"
                  name="EUserName"
                  rules={[
                    {
                      required: true,
                      message: "กรุณากรอกชื่อผู้ใช้งาน",
                    },
                  ]}
                >
                  <Input
                    prefix={<UserOutlined aria-hidden="true" />}
                    autoComplete="username"
                    placeholder="ชื่อผู้ใช้งาน"
                  />
                </Form.Item>

                <Form.Item
                  label="รหัสผ่าน"
                  name="UserPassWord"
                  rules={[
                    {
                      required: true,
                      message: "กรุณากรอกรหัสผ่าน",
                    },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined aria-hidden="true" />}
                    autoComplete="current-password"
                    placeholder="รหัสผ่าน"
                  />
                </Form.Item>

                {error ? (
                  <div className="login-error-alert">
                    <Alert
                      type="error"
                      showIcon
                      closable
                      title={error}
                      onClose={() => setError("")}
                    />
                  </div>
                ) : null}

                <Form.Item className="login-submit-item">
                  <Button
                    type="primary"
                    htmlType="submit"
                    onClick={(event) => {
                      event.preventDefault();
                      form.submit();
                    }}
                    loading={isLoading}
                    disabled={isLoading}
                    block
                    className="login-submit-button"
                  >
                    {isLoading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
                  </Button>
                </Form.Item>
              </Form>
            </ConfigProvider>
          </Box>

          <Text color="#7A8583" fontSize="xs" textAlign="center">
            C Care Contact Center
          </Text>
        </VStack>
      </Box>

      <style jsx global>{`
        .login-ant-form .ant-form-item {
          margin-bottom: 20px;
        }

        .login-ant-form .ant-form-item-has-error {
          margin-bottom: 22px;
          padding-bottom: 8px;
        }

        .login-ant-form .ant-form-item-label {
          padding-bottom: 8px;
        }

        .login-ant-form .ant-form-item-label > label {
          color: #253b3a;
          font-weight: 600;
        }

        .login-ant-form .ant-input-affix-wrapper,
        .login-ant-form .ant-input {
          font-size: 15px;
        }

        .login-ant-form .ant-input-affix-wrapper {
          padding-inline: 16px;
        }

        .login-ant-form .ant-input-affix-wrapper .ant-input {
          padding-inline: 0;
        }

        .login-ant-form .ant-input-prefix {
          color: #6f8582;
          font-size: 17px;
          margin-inline-end: 12px;
        }

        .login-ant-form .ant-input-suffix {
          margin-inline-start: 12px;
        }

        .login-ant-form .ant-form-item-has-error .ant-input-prefix {
          color: #d7193f;
        }

        .login-ant-form .ant-form-item-explain {
          margin-top: 7px;
        }

        .login-ant-form .ant-form-item-explain-error {
          font-size: 14px;
          line-height: 1.5;
        }

        .login-ant-form .ant-input-affix-wrapper-focused,
        .login-ant-form .ant-input-affix-wrapper:focus,
        .login-ant-form .ant-input-affix-wrapper:focus-within {
          border-color: #305553;
          box-shadow: 0 0 0 3px rgba(48, 85, 83, 0.14);
        }

        .login-ant-form .login-error-alert {
          margin: -2px 0 18px;
        }

        .login-ant-form .login-error-alert .ant-alert {
          align-items: flex-start;
          border-radius: 10px;
          padding: 12px 14px;
        }

        .login-ant-form .login-error-alert .ant-alert-icon {
          margin-inline-end: 12px;
          padding-top: 2px;
        }

        .login-ant-form .login-error-alert .ant-alert-close-icon {
          margin-inline-start: 14px;
          padding-top: 2px;
        }

        .login-ant-form .login-submit-item {
          margin-bottom: 0;
        }

        .login-ant-form .login-submit-button {
          min-height: 48px;
          border-color: #305553;
          background: #305553;
          color: #ffffff;
          border-radius: 10px;
          font-weight: 700;
          box-shadow: 0 12px 24px rgba(48, 85, 83, 0.22);
        }

        .login-ant-form .login-submit-button:not(:disabled):hover {
          border-color: #294a48;
          background: #294a48;
          color: #ffffff;
        }

        .login-ant-form .login-submit-button:not(:disabled):active {
          border-color: #203d3b;
          background: #203d3b;
          color: #ffffff;
        }

        .login-ant-form .ant-btn-primary .ant-btn-loading-icon {
          color: #ffffff;
        }
      `}</style>
    </Center>
  );
}
