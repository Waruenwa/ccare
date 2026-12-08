"use client";

import {
  Alert,
  Box,
  Center,
  Flex,
  HStack,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Eye, Inbox } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import ChatMessage from "@/components/ChatMessage";
import ConversationDetails from "@/components/ConversationDetails";
import ConversationList from "@/components/ConversationList";
import CustomerProfilePanel from "@/components/CustomerProfilePanel";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const monitorTabs = [
  { value: "all", label: "Open cases" },
  { value: "unassigned", label: "Unassigned" },
  { value: "closed", label: "Closed" },
];

const tabParams = {
  all: { status: "OPEN" },
  unassigned: { assigned: "unassigned", status: "OPEN" },
  closed: { status: "CLOSED" },
};

export default function CaseMonitorPage() {
  return (
    <AuthGuard>
      <CaseMonitorContent />
    </AuthGuard>
  );
}

function CaseMonitorContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLineUserId = searchParams.get("lineUserId");
  const [activeTab, setActiveTab] = useState("all");
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);

  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "head";
  const selectedLineUserId = selectedConversation?.lineUserId;
  const selectedConversationId = selectedConversation?.conversationId;

  useEffect(() => {
    if (!user) {
      return;
    }

    if (callCenterRole === "callcenter") {
      router.replace("/my-work");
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
        const nextConversations = result.conversations || [];

        setConversations(nextConversations);
        setError("");

        if (requestedLineUserId && !selectedConversationId) {
          const requestedConversation = nextConversations.find(
            (conversation) => conversation.lineUserId === requestedLineUserId
          );

          if (requestedConversation) {
            setSelectedConversation(requestedConversation);
          }
        }

        if (selectedConversationId) {
          const refreshedSelected = nextConversations.find(
            (conversation) => conversation.conversationId === selectedConversationId
          );

          if (refreshedSelected) {
            setSelectedConversation(refreshedSelected);
          }
        }
      } catch (requestError) {
        setError(requestError.message || "Unable to load case monitor");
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
        setError(requestError.message || "Unable to load conversation history");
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
  }

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">Case Monitor is available to Call Center heads only.</Text>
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
          title="Case Monitor"
          visibleTabs={monitorTabs}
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
                <ConversationDetails conversation={selectedConversation} currentUser={user} readOnly />

                <HStack
                  px="5"
                  py="2"
                  bg="blue.50"
                  color="blue.700"
                  borderBottomWidth="1px"
                  borderColor="blue.100"
                  gap="2"
                >
                  <Eye size={15} />
                  <Text fontSize="sm" fontWeight="700">
                    Read-only supervisor view
                  </Text>
                </HStack>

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
                        <Text>Loading conversation history</Text>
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
                  Select a case
                </Text>
                <Text>Conversation history appears here in read-only mode.</Text>
              </VStack>
            </Center>
          )}
        </Flex>
      </Flex>
    </AppShell>
  );
}
