"use client";

import { Box, Center, HStack, Spinner, Tabs, Text, VStack } from "@chakra-ui/react";
import { useMemo } from "react";
import ConversationItem from "./ConversationItem";

const tabs = [
  { value: "mine", label: "งานของฉัน" },
  { value: "unassigned", label: "งานที่ยังไม่มีคนรับ" },
  { value: "all", label: "งานทั้งหมด" },
  { value: "closed", label: "ปิดแล้ว" },
];

function getConversationKey(conversation, index) {
  return (
    conversation.conversationId ||
    conversation.caseNumber ||
    conversation.lineUserId ||
    `conversation-${index}`
  );
}

function getConversationTime(conversation) {
  return new Date(conversation.lastMessageAt || conversation.lastMessageCreatedAt || 0).getTime();
}

function isBetterThreadConversation(candidate, current) {
  if (!current) {
    return true;
  }

  if (candidate.status === "OPEN" && current.status !== "OPEN") {
    return true;
  }

  if (candidate.status !== "OPEN" && current.status === "OPEN") {
    return false;
  }

  return getConversationTime(candidate) > getConversationTime(current);
}

function groupConversationsByLineUser(conversations) {
  const threads = new Map();

  conversations.forEach((conversation, index) => {
    const threadKey = conversation.lineUserId || conversation.conversationId || `conversation-${index}`;
    const current = threads.get(threadKey);

    if (isBetterThreadConversation(conversation, current?.conversation)) {
      threads.set(threadKey, { conversation, index });
    }
  });

  return Array.from(threads.values())
    .sort((left, right) => getConversationTime(right.conversation) - getConversationTime(left.conversation))
    .map((thread) => thread.conversation);
}

export default function ConversationList({
  activeTab,
  conversations,
  isLoading,
  onSelect,
  onTabChange,
  selectedConversationId,
  title = "LINE Inbox",
  visibleTabs = tabs,
}) {
  const visibleConversations = useMemo(
    () => (activeTab === "closed" ? conversations : groupConversationsByLineUser(conversations)),
    [activeTab, conversations]
  );

  return (
    <FlexShell>
      <Box px="4" h="64px" display="flex" alignItems="center" borderBottomWidth="1px" borderColor="gray.200">
        <Text fontSize="md" fontWeight="700" color="gray.900">
          {title}
        </Text>
      </Box>

      <Tabs.Root value={activeTab} onValueChange={(details) => onTabChange(details.value)}>
        <Tabs.List px="3" pt="2">
          {visibleTabs.map((tab) => (
            <Tabs.Trigger key={tab.value} value={tab.value} fontSize="xs" px="2" py="2">
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs.Root>

      <Box overflowY="auto" flex="1" borderTopWidth="1px" borderColor="gray.100">
        {isLoading && visibleConversations.length === 0 ? (
          <Center h="160px">
            <HStack color="gray.500">
              <Spinner size="sm" />
              <Text>กำลังโหลดรายการสนทนา</Text>
            </HStack>
          </Center>
        ) : visibleConversations.length === 0 ? (
          <Center h="180px" px="6">
            <VStack gap="2">
              <Text fontWeight="600" color="gray.700">
                ยังไม่มีรายการ
              </Text>
              <Text fontSize="sm" color="gray.500" textAlign="center">
                รายการจะปรากฏเมื่อลูกค้าส่งข้อความเข้า LINE OA
              </Text>
            </VStack>
          </Center>
        ) : (
          visibleConversations.map((conversation, index) => (
            <ConversationItem
              key={getConversationKey(conversation, index)}
              conversation={conversation}
              isSelected={selectedConversationId === conversation.conversationId}
              onSelect={() => onSelect(conversation)}
            />
          ))
        )}
      </Box>
    </FlexShell>
  );
}

function FlexShell({ children }) {
  return (
    <Box
      w={{ base: "100%", xl: "340px" }}
      minW={{ base: "0", xl: "340px" }}
      maxW={{ base: "none", xl: "340px" }}
      h={{ base: "42%", xl: "100%" }}
      minH={{ base: "260px", xl: "0" }}
      bg="white"
      borderRightWidth={{ base: "0", xl: "1px" }}
      borderBottomWidth={{ base: "1px", xl: "0" }}
      borderColor="gray.200"
      display="flex"
      flexDirection="column"
    >
      {children}
    </Box>
  );
}
