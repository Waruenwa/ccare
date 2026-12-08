"use client";

import { Badge, Box, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import { MessageCircle } from "lucide-react";

function formatTime(value) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "short",
  }).format(new Date(value));
}

function getCollectorMeta(conversation) {
  if (conversation.collectorStatus === "DONE") {
    return { label: "Collector ตอบแล้ว", palette: "green" };
  }

  if (conversation.collectorStatus) {
    return { label: "รอ Collector", palette: "orange" };
  }

  return null;
}

export default function ConversationItem({ conversation, isSelected, onSelect }) {
  const title = conversation.displayName || conversation.lineUserId;
  const collectorMeta = getCollectorMeta(conversation);

  return (
    <Box
      as="button"
      type="button"
      w="100%"
      textAlign="left"
      px="3"
      py="2.5"
      bg={isSelected ? "green.50" : "white"}
      borderLeftWidth="3px"
      borderLeftColor={isSelected ? "green.500" : "transparent"}
      borderBottomWidth="1px"
      borderColor="gray.100"
      _hover={{ bg: isSelected ? "green.50" : "gray.50" }}
      onClick={onSelect}
    >
      <HStack align="flex-start" gap="2.5">
        <Flex
          align="center"
          justify="center"
          boxSize="32px"
          rounded="full"
          bg="green.100"
          color="green.700"
          flexShrink="0"
        >
          <MessageCircle size={16} />
        </Flex>

        <VStack align="stretch" gap="0.5" minW="0" flex="1">
          <Flex justify="space-between" gap="3">
            <Text fontSize="sm" fontWeight="700" color="gray.900" truncate>
              {title}
            </Text>
            <Text fontSize="xs" color="gray.500" flexShrink="0">
              {formatTime(conversation.lastMessageAt)}
            </Text>
          </Flex>

          <Text fontSize="sm" color="gray.600" truncate lineHeight="1.35">
            {conversation.lastMessagePreview || "ยังไม่มีข้อความ"}
          </Text>

          {conversation.caseNumber || conversation.topic ? (
            <HStack gap="1.5" wrap="wrap">
              {conversation.caseNumber ? (
                <Text fontSize="xs" color="gray.500" fontWeight="600">
                  {conversation.caseNumber}
                </Text>
              ) : null}
              {conversation.topic ? (
                <Badge size="sm" colorPalette="purple" variant="subtle">
                  {conversation.topic}
                </Badge>
              ) : null}
            </HStack>
          ) : null}

          <HStack gap="1.5" wrap="wrap">
            <Badge
              size="sm"
              colorPalette={conversation.status === "OPEN" ? "green" : "gray"}
              variant="subtle"
            >
              {conversation.status === "OPEN" ? "Open" : "Closed"}
            </Badge>
            {conversation.assignedUserName ? (
              <Badge size="sm" colorPalette="blue" variant="surface">
                {conversation.assignedUserName}
              </Badge>
            ) : (
              <Badge size="sm" colorPalette="orange" variant="subtle">
                ยังไม่มีคนรับ
              </Badge>
            )}
            {collectorMeta ? (
              <Badge size="sm" colorPalette={collectorMeta.palette} variant="subtle">
                {collectorMeta.label}
              </Badge>
            ) : null}
          </HStack>
        </VStack>
      </HStack>
    </Box>
  );
}
