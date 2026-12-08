"use client";

import { Badge, Box, Button, Flex, HStack, Text, VStack } from "@chakra-ui/react";
import { CheckCircle2, Clock3, Eye, Forward, UserPlus, XCircle } from "lucide-react";

function getCollectorBadge(conversation) {
  if (conversation.collectorStatus === "DONE") {
    return { label: "Collector ตอบแล้ว", palette: "green" };
  }

  if (conversation.collectorStatus) {
    return { label: "รอ Collector", palette: "orange" };
  }

  return null;
}

function getCollectorAction(conversation) {
  if (conversation.collectorStatus === "DONE") {
    return {
      label: "ดูผล Collector",
      palette: "green",
      icon: <Eye size={16} />,
      disabled: false,
    };
  }

  if (conversation.collectorStatus) {
    return {
      label: "รอ Collector",
      palette: "orange",
      icon: <Clock3 size={16} />,
      disabled: true,
    };
  }

  return {
    label: "ส่งต่อ Collector",
    palette: "blue",
    icon: <Forward size={16} />,
    disabled: false,
  };
}

export default function ConversationDetails({
  conversation,
  currentUser,
  isAssigning,
  isClosing,
  isTransferring,
  onAssign,
  onClose,
  onTransfer,
  readOnly = false,
}) {
  if (!conversation) {
    return null;
  }

  const callCenterRole = String(currentUser?.role_ccare || currentUser?.Role_ccare || "")
    .trim()
    .toLowerCase();
  const isAgent = callCenterRole === "callcenter";
  const isAssignedToMe = conversation.assignedUserId === currentUser?.id;
  const isUnassigned = !conversation.assignedUserId;
  const canClose = !readOnly && conversation.status === "OPEN" && isAgent && isAssignedToMe;
  const canClaim =
    !readOnly &&
    conversation.status === "OPEN" &&
    isUnassigned &&
    isAgent;
  const collectorBadge = getCollectorBadge(conversation);
  const collectorAction = getCollectorAction(conversation);
  const shouldEmphasizeClose = conversation.collectorStatus === "DONE";

  return (
    <Flex
      align="flex-start"
      justify="space-between"
      px="4"
      py="3"
      bg="white"
      borderBottomWidth="1px"
      borderColor="gray.200"
      gap="4"
      flexShrink="0"
      minH="86px"
    >
      <VStack align="stretch" gap="2" minW="0" flex="1">
        <HStack gap="2" wrap="wrap">
          <Text fontSize="lg" fontWeight="700" color="gray.900" lineHeight="1.2" truncate>
            {conversation.displayName || conversation.lineUserId}
          </Text>
          <Badge colorPalette={conversation.status === "OPEN" ? "green" : "gray"} variant="subtle">
            {conversation.status}
          </Badge>
          {collectorBadge ? (
            <Badge colorPalette={collectorBadge.palette} variant="subtle">
              {collectorBadge.label}
            </Badge>
          ) : null}
        </HStack>

        <HStack gap="1.5" color="gray.600" fontSize="xs" wrap="wrap" align="center">
          {conversation.caseNumber ? (
            <Badge size="sm" colorPalette="gray" variant="surface">
              {conversation.caseNumber}
            </Badge>
          ) : null}
          {conversation.topic ? (
            <Badge size="sm" colorPalette="purple" variant="subtle">
              {conversation.topic}
            </Badge>
          ) : null}
          <Text wordBreak="break-word" overflowWrap="anywhere">
            {conversation.lineUserId}
          </Text>
        </HStack>

        <VStack align="stretch" gap="0.5">
          <Text color="gray.600" fontSize="xs" truncate>
            ผู้รับผิดชอบ: {conversation.assignedUserName || "ยังไม่มีคนรับ"}
          </Text>
          {conversation.collectorUserId ? (
            <Text color="gray.600" fontSize="xs" truncate>
              ส่งต่อ Collector: {conversation.collectorUserName || conversation.collectorUserId}
            </Text>
          ) : null}
        </VStack>
      </VStack>

      <HStack gap="2" flexShrink="0" pt="1" wrap="wrap" justify="flex-end">
        {canClaim ? (
          <Button size="sm" colorPalette="green" onClick={onAssign} loading={isAssigning}>
            <UserPlus size={16} />
            รับงาน
          </Button>
        ) : null}
        {canClose ? (
          <>
            <Button
              size="sm"
              variant="outline"
              colorPalette={collectorAction.palette}
              onClick={onTransfer}
              loading={isTransferring}
              disabled={collectorAction.disabled}
            >
              {collectorAction.icon}
              {collectorAction.label}
            </Button>
            <Button
              size="sm"
              variant={shouldEmphasizeClose ? "solid" : "outline"}
              colorPalette={shouldEmphasizeClose ? "green" : "red"}
              onClick={onClose}
              loading={isClosing}
            >
              <XCircle size={16} />
              {shouldEmphasizeClose ? "ปิดเคสหลังตรวจผล" : "ปิดเคส"}
            </Button>
          </>
        ) : conversation.status === "CLOSED" ? (
          <HStack color="gray.500">
            <CheckCircle2 size={16} />
            <Text fontSize="sm">ปิดแล้ว</Text>
          </HStack>
        ) : (
          <Box />
        )}
      </HStack>
    </Flex>
  );
}
