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
  VStack,
} from "@chakra-ui/react";
import {
  BriefcaseBusiness,
  Clock,
  MessageCircle,
  RefreshCw,
  UserPlus,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import AvailabilityControl from "@/components/AvailabilityControl";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const mainTabs = [
  { value: "queue", label: "งานรอรับ" },
  { value: "mine", label: "งานของฉัน" },
];

const myCaseFilters = [
  { value: "progress", label: "กำลังดำเนินการ" },
  { value: "waiting", label: "รอลูกค้าตอบ" },
  { value: "followup", label: "ติดตามต่อ" },
  { value: "resolved", label: "ปิดแล้ว" },
];

const WORKING_SHIFT_CODES = ["NORMAL", "OT", "WEEKEND"];
const NORMAL_START_TIME = "08:30";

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

function getBangkokTodayIso(now = new Date()) {
  const parts = getBangkokParts(now);

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function getBangkokMinute(now = new Date()) {
  const parts = getBangkokParts(now);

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

function getScheduleTime(schedule) {
  const startTime = schedule?.startTime || schedule?.shiftTemplate?.startTime;
  const endTime = schedule?.endTime || schedule?.shiftTemplate?.endTime;

  if (!startTime || !endTime) {
    return "";
  }

  return `${startTime}-${endTime}`;
}

function isWeekdayIso(value) {
  if (!value) {
    return false;
  }

  const day = fromIsoDate(value).getUTCDay();
  return day >= 1 && day <= 5;
}

function getEffectiveStartTime(schedule) {
  if (schedule?.shiftTemplate?.code === "OT" && isWeekdayIso(schedule.scheduleDate)) {
    return NORMAL_START_TIME;
  }

  return schedule?.startTime || schedule?.shiftTemplate?.startTime;
}

function getRemainingText(schedule, now = new Date()) {
  const endMinute = parseTimeToMinutes(schedule?.endTime || schedule?.shiftTemplate?.endTime);

  if (endMinute === null) {
    return "";
  }

  const remainingMinutes = Math.max(0, endMinute - getBangkokMinute(now));
  const hours = Math.floor(remainingMinutes / 60);
  const minutes = remainingMinutes % 60;

  return hours > 0 ? `เหลือ ${hours} ชม. ${minutes} นาที` : `เหลือ ${minutes} นาที`;
}

function getTodayState(schedule, now = new Date()) {
  if (!schedule) {
    return {
      hasWorkingSchedule: false,
      canReceiveNow: false,
      palette: "orange",
      title: "วันนี้คุณไม่มีตารางทำงาน",
      shiftText: "ไม่มีตารางทำงาน",
      reason: "โปรดติดต่อหัวหน้า หากต้องการเปลี่ยนตารางเวร",
      remaining: "",
      controlsDisabled: true,
    };
  }

  const shiftTemplate = schedule.shiftTemplate;
  const code = shiftTemplate?.code;
  const hasWorkingSchedule =
    Boolean(shiftTemplate?.canReceiveWork) && WORKING_SHIFT_CODES.includes(code);
  const shiftText = `${getThaiShiftLabel(shiftTemplate)} ${getScheduleTime(schedule)}`.trim();

  if (!hasWorkingSchedule) {
    return {
      hasWorkingSchedule: false,
      canReceiveNow: false,
      palette: "gray",
      title: "วันนี้คุณไม่มีตารางทำงาน",
      shiftText: shiftText || "ไม่มีเวลาทำงาน",
      reason: "โปรดติดต่อหัวหน้า หากต้องการเปลี่ยนตารางเวร",
      remaining: "",
      controlsDisabled: true,
    };
  }

  const effectiveStartTime = getEffectiveStartTime(schedule);
  const startMinute = parseTimeToMinutes(effectiveStartTime);
  const endMinute = parseTimeToMinutes(schedule.endTime || shiftTemplate.endTime);
  const currentMinute = getBangkokMinute(now);

  if (startMinute === null || endMinute === null) {
    return {
      hasWorkingSchedule: true,
      canReceiveNow: false,
      palette: "gray",
      title: "ตารางวันนี้ยังไม่มีเวลาทำงาน",
      shiftText,
      reason: "ยังไม่สามารถรับงานได้จนกว่าจะมีเวลาเริ่มและสิ้นสุดเวร",
      remaining: "",
      controlsDisabled: true,
    };
  }

  if (currentMinute < startMinute) {
    return {
      hasWorkingSchedule: true,
      canReceiveNow: false,
      palette: "blue",
      title: "ยังไม่ถึงเวลาเข้าเวร",
      shiftText,
      reason: `เริ่มรับงานได้หลัง ${effectiveStartTime}`,
      remaining: "",
      controlsDisabled: false,
    };
  }

  if (currentMinute > endMinute) {
    return {
      hasWorkingSchedule: true,
      canReceiveNow: false,
      palette: "gray",
      title: "หมดเวลาเข้าเวรวันนี้แล้ว",
      shiftText,
      reason: "ไม่สามารถรับงานใหม่หลังเวลาสิ้นสุดเวร",
      remaining: "",
      controlsDisabled: false,
    };
  }

  return {
    hasWorkingSchedule: true,
    canReceiveNow: true,
    palette: "green",
    title: "อยู่ในเวลาเข้าเวร",
    shiftText,
    reason: "",
    remaining: getRemainingText(schedule, now),
    controlsDisabled: false,
  };
}

function getThaiShiftLabel(shiftTemplate) {
  const code = shiftTemplate?.code;

  if (code === "NORMAL") {
    return "วันนี้เข้าเวร: ปกติ";
  }

  if (code === "OT") {
    return "วันนี้เข้าเวร: OT";
  }

  if (code === "WEEKEND") {
    return "วันนี้เข้าเวร: เสาร์-อาทิตย์";
  }

  if (code === "LEAVE" || code === "PERSONAL_LEAVE" || code === "VACATION") {
    return "ลากิจ";
  }

  if (code === "SICK" || code === "SICK_LEAVE") {
    return "ลาป่วย";
  }

  if (code === "OFF") {
    return "หยุด";
  }

  return shiftTemplate?.name || "ไม่มีตาราง";
}

function minutesSince(value) {
  if (!value) {
    return 0;
  }

  return Math.floor((Date.now() - new Date(value).getTime()) / 60000);
}

function getMyCaseBucket(conversation) {
  if (conversation.status === "CLOSED") {
    return "resolved";
  }

  if (conversation.lastMessageDirection === "OUTBOUND") {
    return "waiting";
  }

  if (conversation.lastMessageDirection === "INBOUND" && minutesSince(conversation.lastMessageAt) >= 30) {
    return "followup";
  }

  return "progress";
}

function formatWaitingTime(value) {
  if (!value) {
    return "-";
  }

  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} นาที`;
  }

  return `${Math.floor(elapsedMinutes / 60)} ชม. ${elapsedMinutes % 60} นาที`;
}

function getCustomerName(conversation) {
  return (
    conversation.customer?.profile?.fullName ||
    conversation.customer?.lineDisplayName ||
    conversation.displayName ||
    "LINE Customer"
  );
}

function getCustomerId(conversation) {
  return (
    conversation.customer?.profile?.customerIds?.[0] ||
    conversation.caseNumber ||
    conversation.lineUserId
  );
}

export default function MyWorkPage() {
  return (
    <AuthGuard>
      <MyWorkContent />
    </AuthGuard>
  );
}

function MyWorkContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const todayIso = getBangkokTodayIso();
  const weekStart = toIsoDate(getMondayFromIso(todayIso));
  const [schedule, setSchedule] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [cases, setCases] = useState([]);
  const [activeMainTab, setActiveMainTab] = useState("queue");
  const [activeMyCaseFilter, setActiveMyCaseFilter] = useState("progress");
  const [now, setNow] = useState(new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUpdatingAvailability, setIsUpdatingAvailability] = useState(false);
  const [acceptingLineUserId, setAcceptingLineUserId] = useState("");
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");

  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "callcenter";
  const todayState = getTodayState(schedule, now);
  const canAcceptCases = todayState.canReceiveNow && availability?.status === "AVAILABLE";

  const queueCases = useMemo(
    () => (canAcceptCases ? cases.filter((conversation) => !conversation.assignedUserId) : []),
    [canAcceptCases, cases]
  );
  const myCases = useMemo(
    () => cases.filter((conversation) => conversation.assignedUserId === user?.id),
    [cases, user?.id]
  );
  const myFilteredCases = useMemo(
    () => myCases.filter((conversation) => getMyCaseBucket(conversation) === activeMyCaseFilter),
    [activeMyCaseFilter, myCases]
  );
  const myCaseCounts = useMemo(
    () =>
      myCaseFilters.reduce((accumulator, filter) => {
        accumulator[filter.value] = myCases.filter(
          (conversation) => getMyCaseBucket(conversation) === filter.value
        ).length;
        return accumulator;
      }, {}),
    [myCases]
  );

  useEffect(() => {
    if (!user) {
      return;
    }

    if (callCenterRole === "head") {
      router.replace("/team-dashboard");
      return;
    }

    if (!canAccess) {
      router.replace(getRoleHomePath(user));
    }
  }, [callCenterRole, canAccess, router, user]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);

    return () => window.clearInterval(timer);
  }, []);

  const loadMyWork = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const [scheduleResult, availabilityResult, assignedResult, queueResult, chatResult] = await Promise.all([
          api.mySchedules({ weekStart }, { onUnauthorized: handleUnauthorized }),
          api.myAvailability({ onUnauthorized: handleUnauthorized }),
          api.conversations({ assigned: "me" }, { onUnauthorized: handleUnauthorized }),
          api.conversations({ assigned: "unassigned" }, { onUnauthorized: handleUnauthorized }),
          api.chatWork({ onUnauthorized: handleUnauthorized }),
        ]);

        setSchedule(
          (scheduleResult.schedules || []).find((item) => item.scheduleDate === getBangkokTodayIso()) || null
        );
        setAvailability(availabilityResult.availability || null);
        setCases([...(queueResult.conversations || []), ...(assignedResult.conversations || []), ...(chatResult.conversations || [])]);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "โหลดงานของฉันไม่สำเร็จ");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [handleUnauthorized, weekStart]
  );

  useEffect(() => {
    if (canAccess) {
      loadMyWork();
    }
  }, [canAccess, loadMyWork]);

  async function handleAvailabilityChange(status) {
    if (status === availability?.status || todayState.controlsDisabled) {
      return;
    }

    setIsUpdatingAvailability(true);
    setStatusError("");

    try {
      const result = await api.updateMyAvailability(status, {
        onUnauthorized: handleUnauthorized,
      });
      setAvailability(result.availability);
    } catch (requestError) {
      setStatusError(requestError.message || "เปลี่ยนสถานะพร้อมรับงานไม่สำเร็จ");
    } finally {
      setIsUpdatingAvailability(false);
    }
  }

  async function handleAcceptCase(conversation) {
    if (!canAcceptCases) {
      setError("ต้องมีตารางทำงานวันนี้และตั้งสถานะเป็นพร้อมรับงานก่อนรับเคส");
      return;
    }

    setAcceptingLineUserId(conversation.centerConversationId || conversation.lineUserId);
    setError("");

    try {
      if (conversation.channel === 'ARMA') await api.chatAction(conversation.centerConversationId, 'assign', {}, { onUnauthorized: handleUnauthorized });
      else await api.assign(conversation.lineUserId, { onUnauthorized: handleUnauthorized });
      await loadMyWork({ silent: true });
      setActiveMainTab("mine");
      setActiveMyCaseFilter("progress");
    } catch (requestError) {
      setError(requestError.message || "รับงานไม่สำเร็จ");
    } finally {
      setAcceptingLineUserId("");
    }
  }

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">My Work is available to Call Center agents only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="4" maxW="1320px" mx="auto">
          <Flex justify="space-between" align={{ base: "stretch", md: "center" }} gap="4" wrap="wrap">
            <Box>
              <HStack gap="2">
                <BriefcaseBusiness size={24} />
                <Text fontSize="2xl" fontWeight="850" color="gray.900">
                  งานของฉัน
                </Text>
              </HStack>
              <Text color="gray.600" mt="1">
                พื้นที่ทำงานประจำวันสำหรับรับเคสและติดตามงานที่รับแล้ว
              </Text>
            </Box>
            <Button size="sm" variant="outline" loading={isRefreshing} onClick={() => loadMyWork({ silent: true })}>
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
              <Button size="sm" variant="outline" onClick={() => loadMyWork()}>
                Retry
              </Button>
            </Alert.Root>
          ) : null}

          {isLoading ? (
            <Center h="320px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
              <HStack color="gray.500">
                <Spinner size="sm" />
                <Text>กำลังโหลดงานของฉัน</Text>
              </HStack>
            </Center>
          ) : (
            <>
              <TodayStatusBar
                todayState={todayState}
                availability={availability}
                statusError={statusError}
                isUpdatingAvailability={isUpdatingAvailability}
                onAvailabilityChange={handleAvailabilityChange}
              />

              <WorkBoard
                activeMainTab={activeMainTab}
                activeMyCaseFilter={activeMyCaseFilter}
                canAcceptCases={canAcceptCases}
                todayState={todayState}
                queueCases={queueCases}
                myCases={myFilteredCases}
                myCaseCounts={myCaseCounts}
                acceptingLineUserId={acceptingLineUserId}
                onMainTabChange={setActiveMainTab}
                onMyCaseFilterChange={setActiveMyCaseFilter}
                onAccept={handleAcceptCase}
                onOpen={(conversation) =>
                  router.push(conversation.channel === 'ARMA' ? `/arma?conversationId=${encodeURIComponent(conversation.centerConversationId)}` : `/inbox?lineUserId=${encodeURIComponent(conversation.lineUserId)}`)
                }
              />
            </>
          )}
        </VStack>
      </Box>
    </AppShell>
  );
}

function TodayStatusBar({
  todayState,
  availability,
  statusError,
  isUpdatingAvailability,
  onAvailabilityChange,
}) {
  return (
    <Box bg="white" borderWidth="1px" borderColor={`${todayState.palette}.200`} rounded="md" px="4" py="3">
      <Flex gap="4" align={{ base: "stretch", xl: "center" }} justify="space-between" direction={{ base: "column", xl: "row" }}>
        <HStack gap="3" align="start" minW="0">
          <Box color={`${todayState.palette}.600`} mt="1">
            <Clock size={21} />
          </Box>
          <Box minW="0">
            <HStack gap="2" wrap="wrap">
              <Text fontWeight="850" color="gray.900">
                {todayState.shiftText}
              </Text>
              <Badge colorPalette={todayState.palette} variant="subtle">
                {todayState.title}
              </Badge>
              {todayState.remaining ? (
                <Badge colorPalette="green" variant="surface">
                  {todayState.remaining}
                </Badge>
              ) : null}
            </HStack>
            <Text fontSize="sm" color="gray.600" mt="1">
              นี่ไม่ใช่การ check-in/check-out ใช้เพื่อกำหนดว่าจะรับงานใหม่ได้หรือไม่
            </Text>
            {todayState.reason ? (
              <Text fontSize="sm" color="gray.500" mt="1">
                {todayState.reason}
              </Text>
            ) : null}
          </Box>
        </HStack>

        <Box minW={{ xl: "410px" }} bg="gray.50" borderWidth="1px" borderColor="gray.200" rounded="md" px="3" py="3">
          <AvailabilityControl
            status={availability?.status || "OFFLINE"}
            canSetAvailable={todayState.canReceiveNow}
            unavailableReason={todayState.reason}
            isUpdating={isUpdatingAvailability}
            isDisabled={todayState.controlsDisabled}
            onChange={onAvailabilityChange}
            compact
          />
          {statusError ? (
            <Alert.Root status="error" mt="3">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{statusError}</Alert.Title>
              </Alert.Content>
            </Alert.Root>
          ) : null}
        </Box>
      </Flex>
    </Box>
  );
}

function WorkBoard({
  activeMainTab,
  activeMyCaseFilter,
  canAcceptCases,
  todayState,
  queueCases,
  myCases,
  myCaseCounts,
  acceptingLineUserId,
  onMainTabChange,
  onMyCaseFilterChange,
  onAccept,
  onOpen,
}) {
  const queueCount = queueCases.length;
  const myCount = Object.values(myCaseCounts).reduce((total, value) => total + value, 0);

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <Flex px="4" py="3" borderBottomWidth="1px" borderColor="gray.200" align="center" justify="space-between" wrap="wrap" gap="3">
        <Box>
          <Text fontSize="xl" fontWeight="850" color="gray.900">
            งานวันนี้
          </Text>
          <Text fontSize="sm" color="gray.600">
            รับงานจากคิว แล้วทำต่อในงานของฉัน
          </Text>
        </Box>
      </Flex>

      <HStack gap="1" px="3" py="2" borderBottomWidth="1px" borderColor="gray.100" overflowX="auto">
        {mainTabs.map((tab) => (
          <Button
            key={tab.value}
            size="sm"
            variant={activeMainTab === tab.value ? "subtle" : "ghost"}
            colorPalette={activeMainTab === tab.value ? "green" : "gray"}
            onClick={() => onMainTabChange(tab.value)}
          >
            {tab.label}
            <Badge size="sm" variant="surface">
              {tab.value === "queue" ? queueCount : myCount}
            </Badge>
          </Button>
        ))}
      </HStack>

      {activeMainTab === "queue" ? (
        <WaitingQueue
          canAcceptCases={canAcceptCases}
          todayState={todayState}
          cases={queueCases}
          acceptingLineUserId={acceptingLineUserId}
          onAccept={onAccept}
        />
      ) : (
        <MyCaseList
          activeMyCaseFilter={activeMyCaseFilter}
          caseCounts={myCaseCounts}
          cases={myCases}
          onFilterChange={onMyCaseFilterChange}
          onOpen={onOpen}
        />
      )}
    </Box>
  );
}

function WaitingQueue({ canAcceptCases, todayState, cases, acceptingLineUserId, onAccept }) {
  if (!todayState.hasWorkingSchedule) {
    return (
      <CompactEmptyState
        title="วันนี้ไม่มีตารางทำงาน"
        description="โปรดติดต่อหัวหน้า หากต้องการเปลี่ยนตารางเวร"
      />
    );
  }

  if (!canAcceptCases) {
    return (
      <CompactEmptyState
        title="ยังรับงานจากคิวไม่ได้"
        description="ตั้งสถานะเป็นพร้อมรับงานในช่วงเวลาเข้าเวรก่อนรับเคสใหม่"
      />
    );
  }

  if (cases.length === 0) {
    return <CompactEmptyState title="ยังไม่มีงานรอรับ" description="งานของฉันยังเปิดดูได้จากแท็บถัดไป" />;
  }

  return (
    <VStack align="stretch" gap="0">
      {cases.map((conversation) => (
        <CaseRow
          key={conversation.conversationId}
          conversation={conversation}
          actionLabel="รับงาน"
          actionIcon={<UserPlus size={15} />}
          isLoading={acceptingLineUserId === (conversation.centerConversationId || conversation.lineUserId)}
          onAction={() => onAccept(conversation)}
        />
      ))}
    </VStack>
  );
}

function MyCaseList({ activeMyCaseFilter, caseCounts, cases, onFilterChange, onOpen }) {
  return (
    <>
      <HStack gap="1" px="3" py="2" borderBottomWidth="1px" borderColor="gray.100" overflowX="auto">
        {myCaseFilters.map((filter) => (
          <Button
            key={filter.value}
            size="sm"
            variant={activeMyCaseFilter === filter.value ? "subtle" : "ghost"}
            colorPalette={activeMyCaseFilter === filter.value ? "green" : "gray"}
            onClick={() => onFilterChange(filter.value)}
          >
            {filter.label}
            <Badge size="sm" variant="surface">
              {caseCounts[filter.value] || 0}
            </Badge>
          </Button>
        ))}
      </HStack>

      {cases.length === 0 ? (
        <CompactEmptyState title="ไม่มีเคสในสถานะนี้" description="เลือกสถานะอื่น หรือรอรับงานจากคิว" />
      ) : (
        <VStack align="stretch" gap="0">
          {cases.map((conversation) => (
            <CaseRow
              key={conversation.conversationId}
              conversation={conversation}
              actionLabel="เปิดเคส"
              onAction={() => onOpen(conversation)}
              variant="outline"
            />
          ))}
        </VStack>
      )}
    </>
  );
}

function CompactEmptyState({ title, description }) {
  return (
    <Box px="5" py="8">
      <Text fontSize="lg" fontWeight="850" color="gray.900">
        {title}
      </Text>
      <Text color="gray.600" mt="1">
        {description}
      </Text>
    </Box>
  );
}

function CaseRow({
  conversation,
  actionLabel,
  actionIcon = null,
  isLoading = false,
  onAction,
  variant = "solid",
}) {
  return (
    <Flex
      align={{ base: "stretch", lg: "center" }}
      justify="space-between"
      direction={{ base: "column", lg: "row" }}
      gap="3"
      px="4"
      py="3"
      borderTopWidth="1px"
      borderColor="gray.100"
    >
      <Box minW="0">
        <HStack gap="2" wrap="wrap">
          <Text fontSize="sm" fontWeight="850" color="gray.900">
            {getCustomerName(conversation)}
          </Text>
          <Badge colorPalette="green" variant="subtle">
            <MessageCircle size={12} />
            {conversation.channel || 'LINE'}
          </Badge>
          <Badge colorPalette="blue" variant="subtle">
            {conversation.topic || "ทั่วไป"}
          </Badge>
          <Badge colorPalette="gray" variant="subtle">
            ปกติ
          </Badge>
        </HStack>
        <Text fontSize="xs" color="gray.500" mt="1">
          Customer ID: {getCustomerId(conversation)} / รอ {formatWaitingTime(conversation.lastMessageAt)}
        </Text>
        <Text fontSize="sm" color="gray.700" mt="1" truncate>
          {conversation.lastMessagePreview || "-"}
        </Text>
      </Box>
      <Button
        size="sm"
        colorPalette={variant === "solid" ? "green" : "gray"}
        variant={variant}
        loading={isLoading}
        onClick={onAction}
        flexShrink="0"
      >
        {actionIcon}
        {actionLabel}
      </Button>
    </Flex>
  );
}
