"use client";

import {
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  HStack,
  Input,
  Spinner,
  Text,
  Textarea,
  VStack,
} from "@chakra-ui/react";
import { ClipboardCheck, Inbox } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import ChatMessage from "@/components/ChatMessage";
import ConversationDetails from "@/components/ConversationDetails";
import ConversationList from "@/components/ConversationList";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import MessageComposer from "@/components/MessageComposer";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const tabParams = {
  mine: { assigned: "me", status: "OPEN" },
  unassigned: { assigned: "unassigned", status: "OPEN" },
  all: { status: "OPEN" },
  closed: { status: "CLOSED" },
};

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

function CollectorResultCard({ conversation, onReturnToCollector, isTransferring }) {
  if (!conversation?.collectorStatus) {
    return null;
  }

  const isDone = conversation.collectorStatus === "DONE";

  return (
    <Box
      mx="5"
      mt="4"
      mb="0"
      p="4"
      bg={isDone ? "green.50" : "orange.50"}
      borderWidth="1px"
      borderColor={isDone ? "green.200" : "orange.200"}
      borderRadius="md"
      flexShrink="0"
    >
      <HStack align="flex-start" justify="space-between" gap="4" flexWrap="wrap">
        <HStack align="flex-start" gap="3" minW="0">
          <Box color={isDone ? "green.700" : "orange.700"} pt="0.5">
            <ClipboardCheck size={20} />
          </Box>
          <Box minW="0">
            <HStack gap="2" wrap="wrap">
              <Text fontWeight="900" color="gray.900">
                ผลจาก Collector
              </Text>
              <Badge colorPalette={isDone ? "green" : "orange"} variant="subtle">
                {isDone ? "ส่งผลกลับแล้ว" : "กำลังติดตาม"}
              </Badge>
            </HStack>
            <Text mt="1" fontSize="sm" color="gray.700">
              ผู้ดำเนินการ: {conversation.collectorUserName || conversation.collectorUserId || "-"}
            </Text>
            <Text fontSize="sm" color="gray.600">
              อัปเดตล่าสุด: {formatDateTime(conversation.collectorCompletedAt || conversation.collectorAssignedAt)}
            </Text>
          </Box>
        </HStack>

        {isDone ? (
          <Button size="sm" variant="outline" colorPalette="green" onClick={onReturnToCollector} loading={isTransferring}>
            ส่งกลับ Collector อีกครั้ง
          </Button>
        ) : null}
      </HStack>

      {conversation.collectorResult ? (
        <Box mt="3" p="3" bg="white" borderRadius="md" borderWidth="1px" borderColor={isDone ? "green.100" : "orange.100"}>
          <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">
            สรุปผลติดตาม
          </Text>
          <Text color="gray.900" whiteSpace="pre-wrap">
            {conversation.collectorResult}
          </Text>
        </Box>
      ) : null}

      {conversation.collectorNote ? (
        <Box mt="3">
          <Text fontSize="xs" fontWeight="800" color="gray.500" mb="1">
            Note ที่ส่งให้ Collector
          </Text>
          <Text fontSize="sm" color="gray.700" whiteSpace="pre-wrap">
            {conversation.collectorNote}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

export default function InboxPage() {
  return (
    <AuthGuard>
      <InboxContent />
    </AuthGuard>
  );
}

function InboxContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLineUserId = searchParams.get("lineUserId");
  const [activeTab, setActiveTab] = useState("mine");
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isCollectorResultOpen, setIsCollectorResultOpen] = useState(false);
  const [collectorUserId, setCollectorUserId] = useState("");
  const [collectorUserName, setCollectorUserName] = useState("");
  const [collectorNote, setCollectorNote] = useState("");
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);
  const sendRequestRef = useRef(null);

  const selectedLineUserId = selectedConversation?.lineUserId;
  const selectedConversationId = selectedConversation?.conversationId;

  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "callcenter";
  const isAssignedToMe = selectedConversation?.assignedUserId === user?.id;
  const canReply =
    selectedConversation?.status === "OPEN" && canAccess && isAssignedToMe;

  useEffect(() => {
    if (!user) {
      return;
    }

    if (callCenterRole === "head") {
      router.replace("/case-monitor");
      return;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
    }
  }, [callCenterRole, canAccess, router, user]);

  const refreshConversations = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setIsLoadingConversations(true);
      }

      try {
        const result = await api.conversations(tabParams[activeTab], {
          onUnauthorized: handleUnauthorized,
        });
        setConversations(result.conversations || []);
        setError("");

        if (requestedLineUserId && !selectedConversationId) {
          const requestedConversation = result.conversations?.find(
            (conversation) => conversation.lineUserId === requestedLineUserId
          );

          if (requestedConversation) {
            setSelectedConversation(requestedConversation);
          }
        }

        if (selectedConversationId) {
          const refreshedSelected = result.conversations?.find(
            (conversation) => conversation.conversationId === selectedConversationId
          );

          if (refreshedSelected) {
            setSelectedConversation(refreshedSelected);
          }
        }
      } catch (requestError) {
        setError(requestError.message || "โหลดรายการสนทนาไม่สำเร็จ");
      } finally {
        setIsLoadingConversations(false);
      }
    },
    [activeTab, handleUnauthorized, requestedLineUserId, selectedConversationId]
  );

  const refreshMessages = useCallback(
    async ({ silent = false } = {}) => {
      if (!selectedLineUserId) {
        setMessages([]);
        return;
      }

      if (!silent) {
        setIsLoadingMessages(true);
      }

      try {
        const result = await api.messages(selectedLineUserId, {
          conversationId: selectedConversationId,
          onUnauthorized: handleUnauthorized,
        });
        setMessages(result.messages || []);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "โหลดข้อความไม่สำเร็จ");
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [handleUnauthorized, selectedConversationId, selectedLineUserId]
  );

  useEffect(() => {
    if (!canAccess) {
      return undefined;
    }

    refreshConversations();
    const timer = window.setInterval(() => {
      refreshConversations({ silent: true });
    }, 5000);

    return () => window.clearInterval(timer);
  }, [canAccess, refreshConversations]);

  useEffect(() => {
    if (!canAccess) {
      return undefined;
    }

    refreshMessages();

    if (!selectedLineUserId) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      refreshMessages({ silent: true });
    }, 3000);

    return () => window.clearInterval(timer);
  }, [canAccess, refreshMessages, selectedLineUserId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function handleSelectConversation(conversation) {
    setSelectedConversation(conversation);
    setMessages([]);
    setIsTransferOpen(false);
    setIsCollectorResultOpen(false);
  }

  function openTransferPanel() {
    if (!selectedConversation) {
      return;
    }

    setCollectorUserId(selectedConversation.collectorUserId || "");
    setCollectorUserName(selectedConversation.collectorUserName || "");
    setCollectorNote(selectedConversation.collectorNote || "");
    setIsTransferOpen((value) => !value);
  }

  function handleCollectorAction() {
    if (selectedConversation?.collectorStatus === "DONE") {
      setIsTransferOpen(false);
      setIsCollectorResultOpen((value) => !value);
      return;
    }

    setIsCollectorResultOpen(false);
    openTransferPanel();
  }

  function handleReturnToCollector() {
    setIsCollectorResultOpen(false);
    openTransferPanel();
  }

  async function handleAssign() {
    if (!selectedLineUserId) {
      return;
    }

    setIsAssigning(true);
    try {
      const result = await api.assign(selectedLineUserId, {
        onUnauthorized: handleUnauthorized,
      });
      setSelectedConversation(result.conversation);
      await refreshConversations({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "รับงานไม่สำเร็จ");
    } finally {
      setIsAssigning(false);
    }
  }

  async function handleClose() {
    if (!selectedLineUserId) {
      return;
    }

    setIsClosing(true);
    try {
      const result = await api.updateStatus(selectedLineUserId, "CLOSED", {
        onUnauthorized: handleUnauthorized,
      });
      setSelectedConversation(result.conversation);
      await refreshConversations({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "ปิดการสนทนาไม่สำเร็จ");
    } finally {
      setIsClosing(false);
    }
  }

  async function handleTransfer() {
    if (!selectedLineUserId) {
      return;
    }

    if (!collectorUserId.trim()) {
      setError("กรุณาระบุรหัสพนักงาน collector");
      return;
    }

    setIsTransferring(true);
    try {
      const result = await api.transferToCollector(
        selectedLineUserId,
        {
          collectorUserId: collectorUserId.trim(),
          collectorUserName: collectorUserName.trim(),
          collectorNote: collectorNote.trim(),
        },
        {
          onUnauthorized: handleUnauthorized,
        }
      );
      setSelectedConversation(result.conversation);
      setIsTransferOpen(false);
      setIsCollectorResultOpen(false);
      setCollectorUserId("");
      setCollectorUserName("");
      setCollectorNote("");
      await refreshConversations({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "ส่งต่อ collector ไม่สำเร็จ");
    } finally {
      setIsTransferring(false);
    }
  }

  async function handleSend(message) {
    if (!selectedLineUserId) {
      return false;
    }
    if (isSending) return false;
    const signature = JSON.stringify([selectedLineUserId, message]);
    if (sendRequestRef.current?.signature !== signature) sendRequestRef.current = { signature, id: crypto.randomUUID() };

    setIsSending(true);
    try {
      await api.sendMessage(selectedLineUserId, message, {
        onUnauthorized: handleUnauthorized,
        clientMessageId: sendRequestRef.current.id,
      });
      sendRequestRef.current = null;
      await Promise.all([
        refreshMessages({ silent: true }),
        refreshConversations({ silent: true }),
      ]);
      return true;
    } catch (requestError) {
      setError(requestError.message || "ส่งข้อความไม่สำเร็จ");
      return false;
    } finally {
      setIsSending(false);
    }
  }

  const composerNotice = useMemo(() => {
    if (!selectedConversation) {
      return "";
    }

    if (selectedConversation.status === "CLOSED") {
      return "การสนทนานี้ถูกปิดแล้ว";
    }

    if (!canReply) {
      return "คุณยังไม่มีสิทธิ์ตอบการสนทนานี้";
    }

    return "";
  }, [canReply, selectedConversation]);

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">LINE Inbox is available to Call Center agents only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout} contentProps={{ overflow: "hidden" }}>
      <Flex
        flex="1"
        minH="0"
        h={{ base: "calc(100vh - 56px)", lg: "100vh" }}
        direction={{ base: "column", xl: "row" }}
      >
        <ConversationList
          activeTab={activeTab}
          conversations={conversations}
          isLoading={isLoadingConversations}
          onSelect={handleSelectConversation}
          onTabChange={setActiveTab}
          selectedConversationId={selectedConversationId}
        />

        <Flex
          flex="1"
          minW={{ base: "0", xl: "600px" }}
          minH="0"
          h={{ base: "58%", xl: "100vh" }}
        >
          {selectedConversation ? (
            <Flex flex="1" minW="0" minH="0">
              <Flex direction="column" flex="1" minW="0" minH="0">
                <ConversationDetails
                  conversation={selectedConversation}
                  currentUser={user}
                  isAssigning={isAssigning}
                  isClosing={isClosing}
                  isTransferring={isTransferring}
                  onAssign={handleAssign}
                  onClose={handleClose}
                  onTransfer={handleCollectorAction}
                />

                {isTransferOpen ? (
                  <Box px="5" py="4" bg="blue.50" borderBottomWidth="1px" borderColor="blue.100">
                    <VStack align="stretch" gap="3">
                      <HStack justify="space-between" align="center">
                        <Text fontWeight="900" color="blue.950">
                          {selectedConversation?.collectorStatus === "DONE"
                            ? "ส่งกลับ Collector อีกครั้ง"
                            : "ส่งต่อ Collector"}
                        </Text>
                        {selectedConversation?.collectorStatus === "DONE" ? (
                          <Badge colorPalette="green" variant="subtle">
                            มีผลแล้ว
                          </Badge>
                        ) : null}
                      </HStack>
                      <HStack gap="3" align="flex-start" flexWrap="wrap">
                        <Box flex="1" minW="180px">
                          <Text fontSize="xs" fontWeight="700" color="blue.900" mb="1">
                            Collector ID
                          </Text>
                          <Input
                            bg="white"
                            value={collectorUserId}
                            onChange={(event) => setCollectorUserId(event.target.value)}
                            placeholder="เช่น collector01"
                          />
                        </Box>
                        <Box flex="1" minW="180px">
                          <Text fontSize="xs" fontWeight="700" color="blue.900" mb="1">
                            ชื่อ Collector
                          </Text>
                          <Input
                            bg="white"
                            value={collectorUserName}
                            onChange={(event) => setCollectorUserName(event.target.value)}
                            placeholder="ไม่บังคับ"
                          />
                        </Box>
                      </HStack>
                      <Textarea
                        bg="white"
                        value={collectorNote}
                        onChange={(event) => setCollectorNote(event.target.value)}
                        placeholder="สรุปข้อมูลที่ต้องให้ collector โทรติดตาม"
                        minH="84px"
                      />
                      <HStack justify="flex-end">
                        <Button variant="ghost" onClick={() => setIsTransferOpen(false)}>
                          ยกเลิก
                        </Button>
                        <Button colorPalette="blue" onClick={handleTransfer} loading={isTransferring}>
                          ส่งต่อ
                        </Button>
                      </HStack>
                    </VStack>
                  </Box>
                ) : null}

                {isCollectorResultOpen ? (
                  <CollectorResultCard
                    conversation={selectedConversation}
                    onReturnToCollector={handleReturnToCollector}
                    isTransferring={isTransferring}
                  />
                ) : null}

                {error ? (
                  <Alert.Root status="error" mx="5" mt="4">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Title>{error}</Alert.Title>
                    </Alert.Content>
                  </Alert.Root>
                ) : null}

                <Box flex="1" overflowY="auto" p={{ base: "4", xl: "5" }} bg="gray.50">
                  {isLoadingMessages && messages.length === 0 ? (
                    <Center h="100%">
                      <HStack color="gray.500">
                        <Spinner size="sm" />
                        <Text>กำลังโหลดข้อความ</Text>
                      </HStack>
                    </Center>
                  ) : (
                    <VStack align="stretch" gap="4">
                      {messages.map((message) => (
                        <ChatMessage key={message.id} message={message} />
                      ))}
                      <Box ref={messagesEndRef} />
                    </VStack>
                  )}
                </Box>

                {canReply ? (
                  <MessageComposer isSending={isSending} onSend={handleSend} />
                ) : (
                  <Center h="72px" bg="white" borderTopWidth="1px" borderColor="gray.200">
                    <Text color="gray.500">{composerNotice}</Text>
                  </Center>
                )}
              </Flex>

              <Box display={{ base: "none", "2xl": "block" }} flexShrink="0">
                <CustomerProfilePanel conversation={selectedConversation} />
              </Box>
            </Flex>
          ) : (
            <Center flex="1">
              <VStack gap="3" color="gray.500">
                <Inbox size={42} />
                <Text fontSize="lg" fontWeight="600">
                  เลือกรายการสนทนา
                </Text>
                <Text>ข้อความจาก LINE OA จะแสดงที่นี่เมื่อเลือกรายการ</Text>
              </VStack>
            </Center>
          )}
        </Flex>
      </Flex>
    </AppShell>
  );
}
