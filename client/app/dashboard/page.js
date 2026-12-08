"use client";

import {
  Alert,
  Badge,
  Box,
  Button,
  Center,
  Flex,
  HStack,
  SimpleGrid,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import {
  CheckCircle2,
  Clock,
  Inbox,
  MessageCircle,
  RefreshCw,
  Send,
  UserCheck,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import AvailabilityControl from "@/components/AvailabilityControl";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const kpiConfig = [
  { key: "myOpenWork", label: "My Open Work", icon: Inbox, color: "green" },
  { key: "waitingForMe", label: "Waiting for Me", icon: UserCheck, color: "green" },
  { key: "waitingForCustomer", label: "Waiting for Customer", icon: Send, color: "blue" },
  { key: "closedToday", label: "Closed Today", icon: CheckCircle2, color: "gray" },
];

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function fromIsoDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function getBangkokParts(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(now)
    .reduce((accumulator, part) => {
      accumulator[part.type] = part.value;
      return accumulator;
    }, {});
}

function getBangkokTodayIso() {
  const parts = getBangkokParts();

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getBangkokMinute() {
  const parts = getBangkokParts();

  return Number(parts.hour) * 60 + Number(parts.minute);
}

function getMondayFromIso(dateIso) {
  const date = fromIsoDate(dateIso);
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(date, offset);
}

function parseTimeToMinutes(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);

  return hours * 60 + minutes;
}

function getAvailabilityGuard(schedule) {
  if (!schedule) {
    return {
      canSetAvailable: false,
      reason: "No work schedule has been assigned for today.",
    };
  }

  const shiftTemplate = schedule.shiftTemplate;

  if (!shiftTemplate?.canReceiveWork) {
    return {
      canSetAvailable: false,
      reason: "Available is disabled on OFF or leave days.",
    };
  }

  const startMinute = parseTimeToMinutes(shiftTemplate.startTime);
  const endMinute = parseTimeToMinutes(shiftTemplate.endTime);
  const currentMinute = getBangkokMinute();

  if (startMinute === null || endMinute === null) {
    return {
      canSetAvailable: false,
      reason: "Available is disabled for shifts without working hours.",
    };
  }

  if (currentMinute < startMinute) {
    return {
      canSetAvailable: false,
      reason: `Your shift starts at ${shiftTemplate.startTime}.`,
    };
  }

  if (currentMinute > endMinute) {
    return {
      canSetAvailable: false,
      reason: `Your shift ended at ${shiftTemplate.endTime}.`,
    };
  }

  return {
    canSetAvailable: true,
    reason: "",
  };
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}

function DashboardContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [assigningLineUserId, setAssigningLineUserId] = useState("");
  const [error, setError] = useState("");
  const [availability, setAvailability] = useState(null);
  const [todaySchedule, setTodaySchedule] = useState(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);

  const callCenterRole = getCallCenterRole(user);
  const isCallCenterStaff = callCenterRole === "callcenter";
  const canAccess = callCenterRole === "callcenter";
  const canAcceptUnassigned = callCenterRole === "callcenter";
  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
      }).format(new Date()),
    []
  );

  const loadDashboard = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const result = await api.dashboard({
          onUnauthorized: handleUnauthorized,
        });
        setDashboard(result);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "Unable to load dashboard");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [handleUnauthorized]
  );

  const startDashboardPolling = useCallback(() => {
    if (!user) {
      return undefined;
    }

    if (callCenterRole === "head") {
      router.replace("/team-dashboard");
      return undefined;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
      return undefined;
    }

    loadDashboard();
    const timer = window.setInterval(() => {
      loadDashboard({ silent: true });
    }, 10000);

    return () => window.clearInterval(timer);
  }, [callCenterRole, canAccess, loadDashboard, router, user]);

  useEffect(() => startDashboardPolling(), [startDashboardPolling]);

  const loadAvailabilityIndicator = useCallback(async () => {
    if (!isCallCenterStaff) {
      return;
    }

    try {
      const todayIso = getBangkokTodayIso();
      const weekStart = toIsoDate(getMondayFromIso(todayIso));
      const [availabilityResult, scheduleResult] = await Promise.all([
        api.myAvailability({ onUnauthorized: handleUnauthorized }),
        api.mySchedules({ weekStart }, { onUnauthorized: handleUnauthorized }),
      ]);
      const schedules = scheduleResult.schedules || [];

      setAvailability(availabilityResult.availability || null);
      setTodaySchedule(
        schedules.find((schedule) => schedule.scheduleDate === todayIso) || null
      );
      setAvailabilityError("");
    } catch (requestError) {
      setAvailabilityError(requestError.message || "Unable to load availability");
    }
  }, [handleUnauthorized, isCallCenterStaff]);

  useEffect(() => {
    loadAvailabilityIndicator();
  }, [loadAvailabilityIndicator]);

  async function handleAvailabilityChange(status) {
    if (status === availability?.status) {
      return;
    }

    setIsUpdatingAvailability(true);
    setAvailabilityError("");

    try {
      const result = await api.updateMyAvailability(status, {
        onUnauthorized: handleUnauthorized,
      });
      setAvailability(result.availability);
    } catch (requestError) {
      setAvailabilityError(requestError.message || "Unable to update availability");
    } finally {
      setIsUpdatingAvailability(false);
    }
  }

  function openConversation(conversation) {
    router.push(`/inbox?lineUserId=${encodeURIComponent(conversation.lineUserId)}`);
  }

  async function acceptConversation(conversation) {
    setAssigningLineUserId(conversation.lineUserId);
    setError("");

    try {
      await api.assign(conversation.lineUserId, {
        onUnauthorized: handleUnauthorized,
      });
      await loadDashboard({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "Unable to accept conversation");
    } finally {
      setAssigningLineUserId("");
    }
  }

  const counts = dashboard?.counts || {};
  const myActiveWork = dashboard?.myActiveWork || [];
  const unassignedWork = dashboard?.unassignedWork || [];

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">Dashboard is available to Call Center agents only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="6" maxW="1320px" mx="auto">
          <Flex justify="space-between" align={{ base: "start", md: "center" }} gap="4" wrap="wrap">
            <Box>
              <Text fontSize="2xl" fontWeight="800" color="gray.900">
                Dashboard
              </Text>
              <Text color="gray.600">Your active customer service work</Text>
              <Text fontSize="sm" color="gray.500" mt="1">
                {dateLabel}
              </Text>
            </Box>
            <HStack gap="3" align="stretch" wrap="wrap">
              {isCallCenterStaff ? (
                <DashboardAvailabilityIndicator
                  availability={availability}
                  schedule={todaySchedule}
                  error={availabilityError}
                  isUpdating={isUpdatingAvailability}
                  onChange={handleAvailabilityChange}
                />
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadDashboard({ silent: true })}
                loading={isRefreshing}
              >
                <RefreshCw size={16} />
                Refresh
              </Button>
            </HStack>
          </Flex>

          {error ? (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{error}</Alert.Title>
              </Alert.Content>
            </Alert.Root>
          ) : null}

          {isLoading ? (
            <Center h="320px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
              <HStack color="gray.500">
                <Spinner size="sm" />
                <Text>Loading dashboard</Text>
              </HStack>
            </Center>
          ) : (
            <>
              <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
                {kpiConfig.map((item) => (
                  <KpiCard key={item.key} item={item} value={counts[item.key] || 0} />
                ))}
              </SimpleGrid>

              <WorkSection
                title={`MY ACTIVE WORK \u00b7 ${myActiveWork.length}`}
                conversations={myActiveWork}
                emptyText="No active work assigned to you."
                emptyActionLabel="Go to LINE Inbox"
                onEmptyAction={() => router.push("/inbox")}
                actionLabel="Open"
                onAction={openConversation}
                onRowClick={openConversation}
              />

              {canAcceptUnassigned ? (
                <WorkSection
                  title={`UNASSIGNED WORK \u00b7 ${unassignedWork.length}`}
                  conversations={unassignedWork}
                  emptyText="No unassigned work."
                  actionLabel="Accept"
                  onAction={acceptConversation}
                  isActionLoading={(conversation) =>
                    assigningLineUserId === conversation.lineUserId
                  }
                />
              ) : null}
            </>
          )}
        </VStack>
      </Box>
    </AppShell>
  );
}

function KpiCard({ item, value }) {
  const Icon = item.icon;

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="3">
      <HStack justify="space-between" gap="4">
        <Box>
          <Text fontSize="xs" fontWeight="700" color="gray.500">
            {item.label}
          </Text>
          <Text fontSize="2xl" fontWeight="800" color="gray.900" lineHeight="1.2" mt="1">
            {value}
          </Text>
        </Box>
        <Flex
          align="center"
          justify="center"
          boxSize="34px"
          rounded="md"
          bg={`${item.color}.50`}
          color={`${item.color}.700`}
          flexShrink="0"
        >
          <Icon size={18} />
        </Flex>
      </HStack>
    </Box>
  );
}

function DashboardAvailabilityIndicator({ availability, schedule, error, isUpdating, onChange }) {
  const guard = getAvailabilityGuard(schedule);

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="2" minW="260px">
      <AvailabilityControl
        status={availability?.status || "OFFLINE"}
        canSetAvailable={guard.canSetAvailable}
        unavailableReason={guard.reason}
        isUpdating={isUpdating}
        onChange={onChange}
        compact
      />
      {error ? (
        <Text fontSize="xs" color="red.600" mt="2">
          {error}
        </Text>
      ) : null}
    </Box>
  );
}

function WorkSection({
  title,
  conversations,
  emptyText,
  emptyActionLabel,
  onEmptyAction,
  actionLabel,
  onAction,
  onRowClick,
  isActionLoading,
}) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <Flex align="center" justify="space-between" px="4" py="3" borderBottomWidth="1px">
        <Text fontSize="xs" fontWeight="800" color="gray.600">
          {title}
        </Text>
      </Flex>

      {conversations.length === 0 ? (
        <Center minH="132px" px="4">
          <VStack gap="3">
            <Text color="gray.500" fontSize="sm">
              {emptyText}
            </Text>
            {emptyActionLabel ? (
              <Button size="sm" variant="outline" colorPalette="green" onClick={onEmptyAction}>
                {emptyActionLabel}
              </Button>
            ) : null}
          </VStack>
        </Center>
      ) : (
        <VStack align="stretch" gap="0">
          <DesktopHeader />
          {conversations.map((conversation) => (
            <WorkRow
              key={conversation.conversationId || conversation.lineUserId}
              conversation={conversation}
              actionLabel={actionLabel}
              onAction={onAction}
              onRowClick={onRowClick}
              isActionLoading={isActionLoading?.(conversation)}
            />
          ))}
        </VStack>
      )}
    </Box>
  );
}

function DesktopHeader() {
  return (
    <Flex
      display={{ base: "none", lg: "grid" }}
      gridTemplateColumns="1.2fr 92px 1.4fr 132px 132px 92px"
      gap="3"
      px="4"
      py="2"
      bg="gray.50"
      borderBottomWidth="1px"
      borderColor="gray.200"
    >
      {["Customer", "Channel", "Latest", "Status", "Updated", "Action"].map((label) => (
        <Text key={label} fontSize="xs" fontWeight="700" color="gray.500">
          {label}
        </Text>
      ))}
    </Flex>
  );
}

function WorkRow({ conversation, actionLabel, onAction, onRowClick, isActionLoading }) {
  function handleClick() {
    onRowClick?.(conversation);
  }

  function handleKeyDown(event) {
    if (!onRowClick || (event.key !== "Enter" && event.key !== " ")) {
      return;
    }

    event.preventDefault();
    handleClick();
  }

  return (
    <Flex
      as="div"
      role={onRowClick ? "button" : undefined}
      tabIndex={onRowClick ? 0 : undefined}
      textAlign="left"
      display={{ base: "flex", lg: "grid" }}
      gridTemplateColumns={{ lg: "1.2fr 92px 1.4fr 132px 132px 92px" }}
      direction={{ base: "column", lg: "row" }}
      align={{ base: "stretch", lg: "center" }}
      gap={{ base: "2", lg: "3" }}
      w="100%"
      px="4"
      py="3"
      borderBottomWidth="1px"
      borderColor="gray.100"
      bg="white"
      _hover={onRowClick ? { bg: "gray.50" } : undefined}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <Box minW="0">
        <Text fontSize="sm" fontWeight="750" color="gray.900" truncate>
          {conversation.displayName || "LINE Customer"}
        </Text>
        <Text fontSize="xs" color="gray.500" truncate>
          {conversation.caseNumber || conversation.lineUserId}
        </Text>
      </Box>

      <HStack>
        <Badge colorPalette="green" variant="subtle">
          <MessageCircle size={12} />
          LINE
        </Badge>
      </HStack>

      <Text fontSize="sm" color="gray.700" truncate>
        {conversation.lastMessagePreview || conversation.topic || "-"}
      </Text>

      <StatusBadge conversation={conversation} />

      <HStack gap="1.5" color="gray.600">
        <Clock size={14} />
        <Text fontSize="sm">{formatWaitingTime(conversation.lastMessageAt)}</Text>
      </HStack>

      <Button
        size="sm"
        colorPalette={actionLabel === "Accept" ? "green" : "gray"}
        variant={actionLabel === "Accept" ? "solid" : "outline"}
        loading={isActionLoading}
        onClick={(event) => {
          event.stopPropagation();
          onAction?.(conversation);
        }}
      >
        {actionLabel}
      </Button>
    </Flex>
  );
}

function StatusBadge({ conversation }) {
  const label = getWorkStatusLabel(conversation);

  return (
    <Badge colorPalette={label === "Waiting for me" ? "green" : "gray"} variant="subtle">
      {label}
    </Badge>
  );
}

function getWorkStatusLabel(conversation) {
  if (!conversation.assignedUserId) {
    return "Open";
  }

  if (conversation.lastMessageDirection === "INBOUND") {
    return "Waiting for me";
  }

  if (conversation.lastMessageDirection === "OUTBOUND") {
    return "Waiting for customer";
  }

  return "In progress";
}

function formatWaitingTime(value) {
  if (!value) {
    return "-";
  }

  const elapsedMs = Date.now() - new Date(value).getTime();
  const elapsedMinutes = Math.max(0, Math.floor(elapsedMs / 60000));

  if (elapsedMinutes < 1) {
    return "Just now";
  }

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m`;
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60);

  if (elapsedHours < 24) {
    return `${elapsedHours}h`;
  }

  return `${Math.floor(elapsedHours / 24)}d`;
}
