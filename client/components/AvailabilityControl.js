"use client";

import { Badge, Box, Button, HStack, Text, VStack } from "@chakra-ui/react";

export const AVAILABILITY_META = {
  AVAILABLE: {
    label: "พร้อมรับงาน",
    helper: "รับงานใหม่ได้",
    color: "green",
  },
  BREAK: {
    label: "พัก",
    helper: "พักชั่วคราว",
    color: "orange",
  },
  OFFLINE: {
    label: "ไม่พร้อมรับงาน",
    helper: "ไม่รับงานใหม่",
    color: "gray",
  },
};

const statuses = ["AVAILABLE", "BREAK", "OFFLINE"];

export default function AvailabilityControl({
  status = "OFFLINE",
  canSetAvailable = false,
  unavailableReason = "",
  isUpdating = false,
  isDisabled = false,
  onChange,
  compact = false,
}) {
  const activeMeta = AVAILABILITY_META[status] || AVAILABILITY_META.OFFLINE;

  return (
    <VStack align="stretch" gap={compact ? "2" : "3"}>
      <HStack justify="space-between" gap="3" wrap="wrap">
        <HStack gap="2">
          <Box boxSize="9px" rounded="full" bg={`${activeMeta.color}.500`} />
          <Text fontSize={compact ? "sm" : "md"} fontWeight="800" color="gray.900">
            {activeMeta.label}
          </Text>
        </HStack>
        <Badge size="sm" colorPalette={activeMeta.color} variant="subtle">
          {activeMeta.helper}
        </Badge>
      </HStack>

      <HStack gap="2" wrap="wrap">
        {statuses.map((item) => {
          const meta = AVAILABILITY_META[item];
          const isActive = item === status;
          const isButtonDisabled =
            isDisabled || isUpdating || (item === "AVAILABLE" && !canSetAvailable);

          return (
            <Button
              key={item}
              size="sm"
              variant={isActive ? "solid" : "outline"}
              colorPalette={isActive ? meta.color : "gray"}
              loading={isUpdating && isActive}
              disabled={isButtonDisabled}
              onClick={() => onChange?.(item)}
            >
              {meta.label}
            </Button>
          );
        })}
      </HStack>

      {!canSetAvailable && unavailableReason ? (
        <Text fontSize="xs" color="gray.600">
          {unavailableReason}
        </Text>
      ) : null}
    </VStack>
  );
}
