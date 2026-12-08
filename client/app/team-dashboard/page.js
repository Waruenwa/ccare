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
  AlertTriangle,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  Inbox,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const STATUS_META = {
  AVAILABLE: { label: "Available", color: "green" },
  BREAK: { label: "On Break", color: "orange" },
  OFFLINE: { label: "Offline", color: "gray" },
};
const LEAVE_CODES = ["LEAVE", "SICK", "SICK_LEAVE", "PERSONAL_LEAVE", "VACATION"];

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function fromIsoDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function getBangkokDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(new Date(value))
    .reduce((accumulator, part) => {
      accumulator[part.type] = part.value;
      return accumulator;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getMondayFromIso(dateIso) {
  const date = fromIsoDate(dateIso);
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(date, offset);
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

function minutesSince(value) {
  if (!value) {
    return 0;
  }

  return Math.floor((Date.now() - new Date(value).getTime()) / 60000);
}

function isSameBangkokDay(value, dayIso) {
  return value ? getBangkokDate(value) === dayIso : false;
}

function getShiftTime(shiftTemplate) {
  if (!shiftTemplate?.startTime || !shiftTemplate?.endTime) {
    return "No working time";
  }

  return `${shiftTemplate.startTime}-${shiftTemplate.endTime}`;
}

function getScheduleTime(schedule) {
  const startTime = schedule?.startTime || schedule?.shiftTemplate?.startTime;
  const endTime = schedule?.endTime || schedule?.shiftTemplate?.endTime;

  if (!startTime || !endTime) {
    return "No working time";
  }

  return `${startTime}-${endTime}`;
}

function getTodayShiftTime(schedule) {
  if (schedule?.shiftTemplate?.code === "OT") {
    return "08:30-17:30";
  }

  return getScheduleTime(schedule);
}

function getOtStatus(schedule) {
  if (schedule?.shiftTemplate?.code === "OT") {
    return { label: "OT Today", detail: "17:30-20:00", color: "purple" };
  }

  if (LEAVE_CODES.includes(schedule?.shiftTemplate?.code)) {
    return { label: "Not eligible", detail: "On leave", color: "orange" };
  }

  return { label: "No OT", detail: "Normal coverage", color: "gray" };
}

function getShiftBadge(schedule) {
  const code = schedule?.shiftTemplate?.code;

  if (code === "OT") {
    return { label: "Normal Shift", color: "blue" };
  }

  if (code === "WEEKEND") {
    return { label: "Weekend", color: "teal" };
  }

  if (code === "SICK" || code === "SICK_LEAVE") {
    return { label: "Sick Leave", color: "red" };
  }

  if (LEAVE_CODES.includes(code)) {
    return { label: "Leave", color: "yellow" };
  }

  if (code === "OFF") {
    return { label: "Off", color: "gray" };
  }

  return { label: schedule?.shiftTemplate?.name || "No Shift", color: "blue" };
}

function buildCaseStats(conversations, employeeIdentifier, todayIso) {
  const assigned = conversations.filter(
    (conversation) => conversation.assignedUserId === employeeIdentifier
  );
  const open = assigned.filter((conversation) => conversation.status === "OPEN");
  const assignedToday = assigned.filter((conversation) =>
    isSameBangkokDay(conversation.assignedAt, todayIso)
  );
  const resolvedToday = assigned.filter(
    (conversation) =>
      conversation.status === "CLOSED" && isSameBangkokDay(conversation.closedAt, todayIso)
  );
  const pending = open.filter(
    (conversation) =>
      conversation.lastMessageDirection === "INBOUND" &&
      minutesSince(conversation.lastMessageAt) >= 30
  );

  return {
    assignedToday: assignedToday.length,
    inProgress: open.length,
    resolved: resolvedToday.length,
    pending: pending.length,
    open: open.length,
    lastActivity: assigned[0]?.lastMessageAt || null,
  };
}

export default function TeamDashboardPage() {
  return (
    <AuthGuard>
      <TeamDashboardContent />
    </AuthGuard>
  );
}

function TeamDashboardContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const todayIso = getBangkokDate();
  const weekStart = toIsoDate(getMondayFromIso(todayIso));
  const [schedules, setSchedules] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [coverage, setCoverage] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const callCenterRole = getCallCenterRole(user);
  const isHead = callCenterRole === "head";

  useEffect(() => {
    if (user && !isHead) {
      router.replace(getRoleHomePath(user));
    }
  }, [isHead, router, user]);

  const loadTeamDashboard = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const [scheduleResult, availabilityResult, coverageResult, conversationResult] = await Promise.all([
          api.schedules({ weekStart }, { onUnauthorized: handleUnauthorized }),
          api.availability({}, { onUnauthorized: handleUnauthorized }),
          api.coverage({ weekStart }, { onUnauthorized: handleUnauthorized }),
          api.conversations({}, { onUnauthorized: handleUnauthorized }),
        ]);

        setSchedules(scheduleResult.schedules || []);
        setAvailability(availabilityResult.availability || []);
        setCoverage(coverageResult.coverage || []);
        setConversations(conversationResult.conversations || []);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "Unable to load team dashboard");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [handleUnauthorized, weekStart]
  );

  useEffect(() => {
    if (isHead) {
      loadTeamDashboard();
    }
  }, [isHead, loadTeamDashboard]);

  const availabilityByEmployee = useMemo(() => {
    const lookup = new Map();

    availability.forEach((item) => lookup.set(item.employeeIdentifier, item));
    return lookup;
  }, [availability]);

  const todaySchedules = useMemo(
    () => schedules.filter((schedule) => schedule.scheduleDate === todayIso),
    [schedules, todayIso]
  );

  const teamRows = useMemo(
    () =>
      todaySchedules
        .map((schedule) => {
          const availabilityRow = availabilityByEmployee.get(schedule.employeeIdentifier);
          const caseStats = buildCaseStats(conversations, schedule.employeeIdentifier, todayIso);

          return {
            employeeIdentifier: schedule.employeeIdentifier,
            schedule,
            availability: availabilityRow || {
              employeeIdentifier: schedule.employeeIdentifier,
              status: "OFFLINE",
              updatedAt: null,
            },
            caseStats,
          };
        })
        .sort((left, right) => left.employeeIdentifier.localeCompare(right.employeeIdentifier)),
    [availabilityByEmployee, conversations, todaySchedules, todayIso]
  );

  const counts = useMemo(() => {
    const todayCoverage = coverage.find((item) => item.date === todayIso) || {};
    const openCases = conversations.filter((conversation) => conversation.status === "OPEN");
    const unassignedCases = openCases.filter((conversation) => !conversation.assignedUserId);
    const closedToday = conversations.filter(
      (conversation) =>
        conversation.status === "CLOSED" && isSameBangkokDay(conversation.closedAt, todayIso)
    );
    const newToday = conversations.filter((conversation) =>
      isSameBangkokDay(conversation.createdAt, todayIso)
    );

    return {
      scheduledToday: todayCoverage.scheduledStaffCount || 0,
      available: availability.filter((item) => item.status === "AVAILABLE").length,
      break: availability.filter((item) => item.status === "BREAK").length,
      offline: availability.filter((item) => item.status === "OFFLINE").length,
      otStaff: todayCoverage.otCoverageCount || 0,
      leave: todayCoverage.leaveSickCount || todayCoverage.leaveCount || 0,
      newCases: newToday.length,
      unassigned: unassignedCases.length,
      open: openCases.length,
      closedToday: closedToday.length,
    };
  }, [availability, conversations, coverage, todayIso]);

  const workloadRows = useMemo(
    () =>
      teamRows.map((row) => ({
        employeeIdentifier: row.employeeIdentifier,
        ...row.caseStats,
      })),
    [teamRows]
  );
  const needsAttention = useMemo(() => {
    const unassigned = conversations
      .filter((conversation) => conversation.status === "OPEN" && !conversation.assignedUserId)
      .map((conversation) => ({ ...conversation, reason: "Unassigned case" }));
    const waitingTooLong = conversations
      .filter(
        (conversation) =>
          conversation.status === "OPEN" &&
          conversation.assignedUserId &&
          conversation.lastMessageDirection === "INBOUND" &&
          minutesSince(conversation.lastMessageAt) >= 30
      )
      .map((conversation) => ({ ...conversation, reason: "Customer waiting too long" }));

    return [...unassigned, ...waitingTooLong].slice(0, 8);
  }, [conversations]);

  if (!isHead) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">Team Dashboard is available to Call Center heads only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="5" maxW="1480px" mx="auto">
          <Flex justify="space-between" align={{ base: "stretch", md: "center" }} gap="4" wrap="wrap">
            <Box>
              <HStack gap="2">
                <Users size={24} />
                <Text fontSize="2xl" fontWeight="850" color="gray.900">
                  ภาพรวมวันนี้
                </Text>
              </HStack>
              <Text color="gray.600" mt="1">
                Monitor today's schedule separately from live availability.
              </Text>
            </Box>
            <Button
              size="sm"
              variant="outline"
              loading={isRefreshing}
              onClick={() => loadTeamDashboard({ silent: true })}
            >
              <RefreshCw size={16} />
              Refresh
            </Button>
          </Flex>

          {error ? (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{error}</Alert.Title>
              </Alert.Content>
              <Button size="sm" variant="outline" onClick={() => loadTeamDashboard()}>
                Retry
              </Button>
            </Alert.Root>
          ) : null}

          {isLoading ? (
            <Center h="380px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
              <HStack color="gray.500">
                <Spinner size="sm" />
                <Text>Loading team dashboard</Text>
              </HStack>
            </Center>
          ) : (
            <>
              <TodayOverview counts={counts} />
              <SimpleGrid columns={{ base: 1, "2xl": 2 }} gap="5" alignItems="start">
                <TodayTeamStatus rows={teamRows} />
                <CaseWorkload rows={workloadRows} unassignedCount={counts.unassigned} />
              </SimpleGrid>
              <NeedsAttention
                conversations={needsAttention}
                onOpen={(conversation) =>
                  router.push(`/case-monitor?lineUserId=${encodeURIComponent(conversation.lineUserId)}`)
                }
              />
            </>
          )}
        </VStack>
      </Box>
    </AppShell>
  );
}

function TodayOverview({ counts }) {
  const staffingCards = [
    { label: "Scheduled today", value: counts.scheduledToday, icon: Users, color: "blue" },
    { label: "Available", value: counts.available, icon: UserCheck, color: "green" },
    { label: "On Break", value: counts.break, icon: Clock, color: "orange" },
    { label: "Offline / not ready", value: counts.offline, icon: AlertTriangle, color: "gray" },
    { label: "Leave / Sick leave", value: counts.leave, icon: AlertTriangle, color: "yellow" },
    { label: "OT Today", value: counts.otStaff, icon: Clock, color: "purple" },
  ];
  const caseCards = [
    { label: "New cases today", value: counts.newCases, icon: Inbox, color: "blue" },
    { label: "Unassigned cases", value: counts.unassigned, icon: BriefcaseBusiness, color: "orange" },
    { label: "Open cases", value: counts.open, icon: Inbox, color: "green" },
    { label: "Closed today", value: counts.closedToday, icon: CheckCircle2, color: "gray" },
  ];

  return (
    <VStack align="stretch" gap="4">
      <MetricGroup title="Staffing Today" cards={staffingCards} columns={{ base: 1, sm: 2, xl: 6 }} />
      <MetricGroup title="Case Activity" cards={caseCards} columns={{ base: 1, sm: 2, xl: 4 }} />
    </VStack>
  );
}

function MetricGroup({ title, cards, columns }) {
  return (
    <Box>
      <Text fontSize="sm" fontWeight="900" color="gray.700" mb="2">
        {title}
      </Text>
      <SimpleGrid columns={columns} gap="3">
        {cards.map((card) => (
          <OverviewCard key={card.label} card={card} />
        ))}
      </SimpleGrid>
    </Box>
  );
}

function OverviewCard({ card }) {
  const Icon = card.icon;

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="3">
      <HStack justify="space-between" gap="3">
        <Box minW="0">
          <Text fontSize="xs" fontWeight="750" color="gray.500" truncate>
            {card.label}
          </Text>
          <Text fontSize="2xl" fontWeight="900" color="gray.900">
            {card.value}
          </Text>
        </Box>
        <Flex align="center" justify="center" boxSize="34px" rounded="md" bg={`${card.color}.50`} color={`${card.color}.700`}>
          <Icon size={18} />
        </Flex>
      </HStack>
    </Box>
  );
}

function TodayTeamStatus({ rows }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <SectionHeader title="Today's Team Status" />
      {rows.length === 0 ? (
        <EmptyBlock text="No staff scheduled today." />
      ) : (
        <VStack align="stretch" gap="0">
          <Flex display={{ base: "none", lg: "grid" }} gridTemplateColumns="1.35fr 1fr 0.9fr 0.9fr 1fr 100px" gap="3" px="4" py="2" bg="gray.50">
            {["Employee", "Today's shift", "Availability", "OT status", "Assigned / Open", "Action"].map((label) => (
              <Text key={label} fontSize="xs" fontWeight="800" color="gray.500">
                {label}
              </Text>
            ))}
          </Flex>
          {rows.map((row) => (
            <TeamStatusRow key={row.employeeIdentifier} row={row} />
          ))}
        </VStack>
      )}
    </Box>
  );
}

function TeamStatusRow({ row }) {
  const availabilityMeta = STATUS_META[row.availability.status] || STATUS_META.OFFLINE;
  const shiftBadge = getShiftBadge(row.schedule);
  const otStatus = getOtStatus(row.schedule);

  return (
    <Flex display={{ base: "flex", lg: "grid" }} gridTemplateColumns="1.35fr 1fr 0.9fr 0.9fr 1fr 100px" direction={{ base: "column", lg: "row" }} gap="3" px="4" py="3" borderTopWidth="1px" borderColor="gray.100">
      <Box minW="0">
        <Text fontSize="sm" fontWeight="800" color="gray.900" truncate>
          {row.employeeIdentifier}
        </Text>
        <Text fontSize="xs" color="gray.500" truncate>
          {row.employeeIdentifier}
        </Text>
      </Box>
      <VStack align="start" gap="1">
        <Badge colorPalette={shiftBadge.color} variant="subtle">
          {shiftBadge.label}
        </Badge>
        <Text fontSize="xs" color="gray.600">
          {getTodayShiftTime(row.schedule)}
        </Text>
      </VStack>
      <Badge colorPalette={availabilityMeta.color} variant="subtle" w="fit-content">
        {availabilityMeta.label}
      </Badge>
      <VStack align="start" gap="1">
        <Badge colorPalette={otStatus.color} variant="subtle">
          {otStatus.label}
        </Badge>
        <Text fontSize="xs" color="gray.500">
          {otStatus.detail}
        </Text>
      </VStack>
      <VStack align="start" gap="0">
        <Text fontSize="sm" color="gray.800" fontWeight="750">
          {row.caseStats.assignedToday} assigned / {row.caseStats.open} open
        </Text>
        <Text fontSize="xs" color="gray.500">
          Last {formatDateTime(row.caseStats.lastActivity)}
        </Text>
      </VStack>
      <Button size="xs" variant="outline">Workload</Button>
    </Flex>
  );
}

function CaseWorkload({ rows, unassignedCount }) {
  const maxOpen = Math.max(1, ...rows.map((row) => row.open));

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <SectionHeader title="Case Workload Today" actionText={`${unassignedCount} unassigned`} />
      {rows.length === 0 ? (
        <EmptyBlock text="No staff workload to show." />
      ) : (
        <VStack align="stretch" gap="0">
          {rows.map((row) => (
            <Box key={row.employeeIdentifier} px="4" py="3" borderTopWidth="1px" borderColor="gray.100">
              <Flex justify="space-between" gap="3" align="center">
                <Box minW="0">
                  <Text fontSize="sm" fontWeight="800" color="gray.900" truncate>
                    {row.employeeIdentifier}
                  </Text>
                  <Text fontSize="xs" color="gray.500">
                    Assigned {row.assignedToday} / In progress {row.inProgress} / Resolved {row.resolved} / Pending {row.pending}
                  </Text>
                </Box>
                <Badge colorPalette={row.pending > 0 ? "orange" : "gray"} variant="subtle">
                  {row.open} open
                </Badge>
              </Flex>
              <Box mt="2" h="8px" bg="gray.100" rounded="full" overflow="hidden">
                <Box h="100%" w={`${Math.min(100, (row.open / maxOpen) * 100)}%`} bg={row.pending > 0 ? "orange.500" : "green.500"} />
              </Box>
            </Box>
          ))}
        </VStack>
      )}
    </Box>
  );
}

function NeedsAttention({ conversations, onOpen }) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <SectionHeader title="Needs Attention" actionText={`${conversations.length} item(s)`} />
      {conversations.length === 0 ? (
        <EmptyBlock text="No urgent cases right now." />
      ) : (
        <VStack align="stretch" gap="0">
          {conversations.map((conversation) => (
            <Flex key={`${conversation.conversationId}-${conversation.reason}`} align={{ base: "stretch", md: "center" }} justify="space-between" direction={{ base: "column", md: "row" }} gap="3" px="4" py="3" borderTopWidth="1px" borderColor="gray.100">
              <Box minW="0">
                <HStack gap="2" wrap="wrap">
                  <Badge colorPalette={!conversation.assignedUserId ? "orange" : "red"} variant="subtle">
                    {conversation.reason}
                  </Badge>
                  <Text fontSize="sm" fontWeight="800" color="gray.900">
                    {conversation.caseNumber || conversation.displayName}
                  </Text>
                </HStack>
                <Text fontSize="sm" color="gray.600" truncate mt="1">
                  {conversation.displayName} / {conversation.lastMessagePreview || conversation.topic || "-"}
                </Text>
              </Box>
              <HStack gap="2" wrap="wrap">
                <Button size="sm" variant="outline" onClick={() => onOpen(conversation)}>
                  Open
                </Button>
              </HStack>
            </Flex>
          ))}
        </VStack>
      )}
    </Box>
  );
}

function SectionHeader({ title, actionText }) {
  return (
    <Flex align="center" justify="space-between" px="4" py="3" borderBottomWidth="1px" borderColor="gray.200">
      <Text fontSize="sm" fontWeight="900" color="gray.800">
        {title}
      </Text>
      {actionText ? (
        <Badge colorPalette="gray" variant="surface">
          {actionText}
        </Badge>
      ) : null}
    </Flex>
  );
}

function EmptyBlock({ text }) {
  return (
    <Center minH="126px" px="4">
      <Text color="gray.500">{text}</Text>
    </Center>
  );
}
