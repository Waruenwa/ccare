"use client";

import {
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  HStack,
  Spinner,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { CheckCircle2, ClipboardList, PhoneCall, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

function formatDateTime(value) {
  if (!value) return "-";

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

export default function CollectorWorkPage() {
  return (
    <AuthGuard>
      <CollectorWorkContent />
    </AuthGuard>
  );
}

function CollectorWorkContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const role = getCallCenterRole(user);
  const canAccess = role === "collector";
  const [activeStatus, setActiveStatus] = useState("PENDING");
  const [cases, setCases] = useState([]);
  const [selectedCase, setSelectedCase] = useState(null);
  const [collectorNote, setCollectorNote] = useState("");
  const [collectorResult, setCollectorResult] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      return;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
    }
  }, [canAccess, router, user]);

  const loadCases = useCallback(
    async ({ silent = false } = {}) => {
      if (!canAccess) {
        return;
      }

      if (!silent) {
        setIsLoading(true);
      }

      try {
        const result = await api.collectorCases(
          { status: activeStatus },
          { onUnauthorized: handleUnauthorized }
        );
        const rows = result.cases || [];
        setCases(rows);
        setError("");

        setSelectedCase((current) => {
          if (!current) {
            return rows[0] || null;
          }

          return rows.find((item) => item.conversationId === current.conversationId) || rows[0] || null;
        });
      } catch (requestError) {
        setError(requestError.message || "โหลดงาน collector ไม่สำเร็จ");
      } finally {
        setIsLoading(false);
      }
    },
    [activeStatus, canAccess, handleUnauthorized]
  );

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  useEffect(() => {
    setCollectorNote(selectedCase?.collectorNote || "");
    setCollectorResult(selectedCase?.collectorResult || "");
  }, [selectedCase]);

  async function handleSave(status) {
    if (!selectedCase) {
      return;
    }

    setIsSaving(true);
    try {
      const result = await api.updateCollectorCase(
        selectedCase.conversationId,
        {
          collectorStatus: status,
          collectorNote,
          collectorResult,
        },
        { onUnauthorized: handleUnauthorized }
      );
      setSelectedCase(result.case);
      await loadCases({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "บันทึกผล collector ไม่สำเร็จ");
    } finally {
      setIsSaving(false);
    }
  }

  const selectedCustomer = selectedCase?.customer?.profile;
  const phoneNumber = selectedCustomer?.phoneNumber || selectedCase?.customer?.phoneLast4 || "-";
  const hasDoneResult = useMemo(
    () => String(collectorResult || "").trim().length > 0,
    [collectorResult]
  );

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <Text fontWeight="700" color="gray.800">Access denied</Text>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout} contentProps={{ overflow: "hidden" }}>
      <Flex h={{ base: "calc(100vh - 56px)", lg: "100vh" }} minH="0" direction={{ base: "column", xl: "row" }}>
        <Box w={{ base: "100%", xl: "390px" }} h={{ base: "42%", xl: "100%" }} bg="white" borderRightWidth="1px" borderColor="gray.200" minH="0">
          <Flex align="center" justify="space-between" px="5" py="4" borderBottomWidth="1px" borderColor="gray.200">
            <HStack>
              <ClipboardList size={20} />
              <Text fontSize="lg" fontWeight="800">งานที่ส่งมา</Text>
            </HStack>
            <Button size="sm" variant="ghost" onClick={() => loadCases()} loading={isLoading}>
              <RefreshCw size={16} />
            </Button>
          </Flex>

          <HStack px="4" py="3" borderBottomWidth="1px" borderColor="gray.100">
            <Button
              size="sm"
              variant={activeStatus === "PENDING" ? "solid" : "ghost"}
              colorPalette={activeStatus === "PENDING" ? "blue" : "gray"}
              onClick={() => setActiveStatus("PENDING")}
            >
              รอติดตาม
            </Button>
            <Button
              size="sm"
              variant={activeStatus === "DONE" ? "solid" : "ghost"}
              colorPalette={activeStatus === "DONE" ? "green" : "gray"}
              onClick={() => setActiveStatus("DONE")}
            >
              ส่งผลแล้ว
            </Button>
          </HStack>

          <Box overflowY="auto" h="calc(100% - 112px)">
            {isLoading && cases.length === 0 ? (
              <Center h="100%">
                <HStack color="gray.500">
                  <Spinner size="sm" />
                  <Text>กำลังโหลดงาน</Text>
                </HStack>
              </Center>
            ) : cases.length === 0 ? (
              <Center h="100%" px="6">
                <VStack color="gray.500">
                  <CheckCircle2 size={32} />
                  <Text fontWeight="700">ยังไม่มีงานในสถานะนี้</Text>
                </VStack>
              </Center>
            ) : (
              <VStack align="stretch" gap="0">
                {cases.map((item) => (
                  <Box
                    key={item.conversationId}
                    as="button"
                    textAlign="left"
                    px="5"
                    py="4"
                    borderBottomWidth="1px"
                    borderColor="gray.100"
                    bg={selectedCase?.conversationId === item.conversationId ? "green.50" : "white"}
                    _hover={{ bg: "gray.50" }}
                    onClick={() => setSelectedCase(item)}
                  >
                    <HStack justify="space-between" align="flex-start" gap="3">
                      <Box minW="0">
                        <Text fontWeight="800" color="gray.900" truncate>
                          {item.displayName || item.lineUserId}
                        </Text>
                        <Text fontSize="sm" color="gray.600" truncate>
                          {item.caseNumber || item.conversationId}
                        </Text>
                      </Box>
                      <Badge colorPalette={item.collectorStatus === "DONE" ? "green" : "blue"}>
                        {item.collectorStatus}
                      </Badge>
                    </HStack>
                    <Text mt="2" color="gray.600" fontSize="sm" truncate>
                      {item.collectorNote || item.topic || "ไม่มี note ส่งต่อ"}
                    </Text>
                  </Box>
                ))}
              </VStack>
            )}
          </Box>
        </Box>

        <Flex flex="1" minW="0" minH="0" direction={{ base: "column", "2xl": "row" }}>
          <Box flex="1" minW="0" overflowY="auto" p={{ base: "4", xl: "6" }}>
            {error ? (
              <Alert.Root status="error" mb="4">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>{error}</Alert.Title>
                </Alert.Content>
              </Alert.Root>
            ) : null}

            {selectedCase ? (
              <VStack align="stretch" gap="4">
                <Box bg="white" borderWidth="1px" borderColor="gray.200" borderRadius="md" p="5">
                  <HStack justify="space-between" align="flex-start" gap="4" flexWrap="wrap">
                    <Box>
                      <Text fontSize="2xl" fontWeight="900" color="gray.900">
                        {selectedCase.displayName || selectedCase.lineUserId}
                      </Text>
                      <HStack mt="2" gap="2" wrap="wrap">
                        <Badge colorPalette="gray">{selectedCase.caseNumber}</Badge>
                        <Badge colorPalette="purple">{selectedCase.topic || "ทั่วไป"}</Badge>
                        <Badge colorPalette={selectedCase.collectorStatus === "DONE" ? "green" : "blue"}>
                          {selectedCase.collectorStatus}
                        </Badge>
                      </HStack>
                    </Box>
                    <HStack color="gray.700">
                      <PhoneCall size={18} />
                      <Text fontWeight="800">{phoneNumber}</Text>
                    </HStack>
                  </HStack>

                  <Box mt="5" bg="gray.50" borderRadius="md" p="4">
                    <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">
                      NOTE จาก Callcenter
                    </Text>
                    <Text color="gray.800" whiteSpace="pre-wrap">
                      {selectedCase.collectorNote || "-"}
                    </Text>
                  </Box>

                  <HStack mt="4" color="gray.500" fontSize="sm" wrap="wrap">
                    <Text>ส่งมาเมื่อ: {formatDateTime(selectedCase.collectorAssignedAt)}</Text>
                    <Text>เจ้าของเคส: {selectedCase.assignedUserName || "-"}</Text>
                  </HStack>
                </Box>

                <Box bg="white" borderWidth="1px" borderColor="gray.200" borderRadius="md" p="5">
                  <Text fontWeight="800" color="gray.900" mb="3">
                    อัปเดตผลติดตาม
                  </Text>
                  <VStack align="stretch" gap="3">
                    <Textarea
                      value={collectorNote}
                      onChange={(event) => setCollectorNote(event.target.value)}
                      placeholder="บันทึก note ระหว่างติดตาม"
                      minH="90px"
                    />
                    <Textarea
                      value={collectorResult}
                      onChange={(event) => setCollectorResult(event.target.value)}
                      placeholder="สรุปผลให้ callcenter เห็นก่อนปิดเคส"
                      minH="130px"
                    />
                    <HStack justify="flex-end" flexWrap="wrap">
                      <Button variant="outline" onClick={() => handleSave("PENDING")} loading={isSaving}>
                        บันทึกไว้ก่อน
                      </Button>
                      <Button colorPalette="green" onClick={() => handleSave("DONE")} loading={isSaving} disabled={!hasDoneResult}>
                        ส่งผลกลับ Callcenter
                      </Button>
                    </HStack>
                  </VStack>
                </Box>
              </VStack>
            ) : (
              <Center minH="100%">
                <VStack color="gray.500">
                  <ClipboardList size={42} />
                  <Text fontSize="lg" fontWeight="700">เลือกงานจากรายการด้านซ้าย</Text>
                </VStack>
              </Center>
            )}
          </Box>

          {selectedCase ? (
            <Box display={{ base: "none", "2xl": "block" }} flexShrink="0">
              <CustomerProfilePanel conversation={selectedCase} />
            </Box>
          ) : null}
        </Flex>
      </Flex>
    </AppShell>
  );
}
