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
import { CalendarClock, ChevronLeft, ChevronRight, Clock, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const DAY_LABELS = ["จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์", "อาทิตย์"];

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

function getMondayFromIso(dateIso) {
  const date = fromIsoDate(dateIso);
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(date, offset);
}

function formatWeekRange(weekStart) {
  const start = fromIsoDate(weekStart);
  const end = addDays(start, 6);
  const formatter = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return `${formatter.format(start)} - ${formatter.format(end)}`;
}

function formatDateLabel(value) {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(fromIsoDate(value));
}

function formatFullDate(value) {
  return new Intl.DateTimeFormat("th-TH", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(fromIsoDate(value));
}

function getScheduleTime(schedule) {
  const startTime = schedule?.startTime || schedule?.shiftTemplate?.startTime;
  const endTime = schedule?.endTime || schedule?.shiftTemplate?.endTime;

  if (!startTime || !endTime) {
    return "";
  }

  return `${startTime}-${endTime}`;
}

function getThaiShiftLabel(shiftTemplate) {
  const code = shiftTemplate?.code;

  if (code === "NORMAL") {
    return "ปกติ";
  }

  if (code === "OT") {
    return "OT";
  }

  if (code === "WEEKEND") {
    return "เสาร์-อาทิตย์";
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

function getShiftPalette(shiftTemplate) {
  return shiftTemplate?.color || "gray";
}

export default function MySchedulePage() {
  return (
    <AuthGuard>
      <MyScheduleContent />
    </AuthGuard>
  );
}

function MyScheduleContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const todayIso = getBangkokTodayIso();
  const [weekStart, setWeekStart] = useState(toIsoDate(getMondayFromIso(todayIso)));
  const [schedules, setSchedules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  const callCenterRole = getCallCenterRole(user);
  const canAccess = callCenterRole === "callcenter";

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_unused, index) => {
        const date = addDays(fromIsoDate(weekStart), index);

        return {
          date: toIsoDate(date),
          label: DAY_LABELS[index],
        };
      }),
    [weekStart]
  );

  const schedulesByDate = useMemo(() => {
    const lookup = new Map();

    schedules.forEach((schedule) => {
      lookup.set(schedule.scheduleDate, schedule);
    });

    return lookup;
  }, [schedules]);

  const todaySchedule = schedulesByDate.get(getBangkokTodayIso());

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

  const loadMySchedule = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const scheduleResult = await api.mySchedules(
          { weekStart },
          { onUnauthorized: handleUnauthorized }
        );

        setSchedules(scheduleResult.schedules || []);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "โหลดตารางของฉันไม่สำเร็จ");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [handleUnauthorized, weekStart]
  );

  useEffect(() => {
    if (canAccess) {
      loadMySchedule();
    }
  }, [canAccess, loadMySchedule]);

  function changeWeek(offsetDays) {
    setWeekStart((currentValue) => toIsoDate(addDays(fromIsoDate(currentValue), offsetDays)));
  }

  function goToCurrentWeek() {
    setWeekStart(toIsoDate(getMondayFromIso(getBangkokTodayIso())));
  }

  if (!canAccess) {
    return (
      <AppShell user={user} onLogout={logout}>
        <Center minH="100vh">
          <VStack gap="3">
            <Text fontSize="lg" fontWeight="700" color="gray.900">
              Access denied
            </Text>
            <Text color="gray.500">My Schedule is available to Call Center agents only.</Text>
          </VStack>
        </Center>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onLogout={logout}>
      <Box p={{ base: "4", lg: "6" }}>
        <VStack align="stretch" gap="5" maxW="1180px" mx="auto">
          <Flex justify="space-between" align={{ base: "stretch", md: "center" }} gap="4" wrap="wrap">
            <Box>
              <HStack gap="2">
                <CalendarClock size={23} />
                <Text fontSize="2xl" fontWeight="800" color="gray.900">
                  ตารางของฉัน
                </Text>
              </HStack>
              <Text color="gray.600" mt="1">
                ดูตารางเวรส่วนตัวเท่านั้น ไม่ใช่หน้ารับงานหรือแก้ไขตาราง
              </Text>
            </Box>
            <Button size="sm" variant="outline" loading={isRefreshing} onClick={() => loadMySchedule({ silent: true })}>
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
              <Button size="sm" variant="outline" onClick={() => loadMySchedule()}>
                Retry
              </Button>
            </Alert.Root>
          ) : null}

          {isLoading ? (
            <Center h="320px" bg="white" borderWidth="1px" borderColor="gray.200" rounded="md">
              <HStack color="gray.500">
                <Spinner size="sm" />
                <Text>กำลังโหลดตารางของฉัน</Text>
              </HStack>
            </Center>
          ) : (
            <>
              <TodaySummary schedule={todaySchedule} todayIso={getBangkokTodayIso()} />

              <WeeklySchedule
                weekStart={weekStart}
                weekDays={weekDays}
                schedulesByDate={schedulesByDate}
                todayIso={getBangkokTodayIso()}
                onPrevious={() => changeWeek(-7)}
                onCurrent={goToCurrentWeek}
                onNext={() => changeWeek(7)}
              />
            </>
          )}
        </VStack>
      </Box>
    </AppShell>
  );
}

function TodaySummary({ schedule, todayIso }) {
  const shiftTemplate = schedule?.shiftTemplate;
  const color = getShiftPalette(shiftTemplate);

  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" px="4" py="4">
      <Flex justify="space-between" align={{ base: "stretch", md: "center" }} gap="4" direction={{ base: "column", md: "row" }}>
        <Box>
          <Text fontSize="xs" fontWeight="850" color="gray.500">
            ตารางวันนี้
          </Text>
          <Text fontSize="xl" fontWeight="850" color="gray.900" mt="1">
            {schedule ? getThaiShiftLabel(shiftTemplate) : "วันนี้ไม่มีตารางทำงาน"}
          </Text>
          <Text color="gray.600" mt="1">
            {formatFullDate(todayIso)}
          </Text>
        </Box>

        <VStack align={{ base: "start", md: "end" }} gap="1">
          <Badge colorPalette={color} variant={schedule ? "solid" : "subtle"} size="lg">
            {schedule ? getThaiShiftLabel(shiftTemplate) : "ไม่มีตาราง"}
          </Badge>
          <HStack gap="1.5" color="gray.700">
            <Clock size={15} />
            <Text fontSize="sm" fontWeight="700">
              {getScheduleTime(schedule) || "ไม่มีเวลาทำงาน"}
            </Text>
          </HStack>
          {schedule?.replacementFor ? (
            <Badge colorPalette="purple" variant="subtle">
              แทนกะ {schedule.replacementFor.employeeIdentifier}
            </Badge>
          ) : null}
        </VStack>
      </Flex>
    </Box>
  );
}

function WeeklySchedule({
  weekStart,
  weekDays,
  schedulesByDate,
  todayIso,
  onPrevious,
  onCurrent,
  onNext,
}) {
  return (
    <Box bg="white" borderWidth="1px" borderColor="gray.200" rounded="md" overflow="hidden">
      <Flex justify="space-between" align={{ base: "stretch", md: "center" }} gap="3" wrap="wrap" px="4" py="3" borderBottomWidth="1px">
        <Box>
          <Text fontSize="lg" fontWeight="800" color="gray.900">
            ตารางรายสัปดาห์
          </Text>
          <Text fontSize="sm" color="gray.600">
            {formatWeekRange(weekStart)}
          </Text>
        </Box>
        <HStack gap="2" wrap="wrap">
          <Button size="sm" variant="outline" onClick={onPrevious}>
            <ChevronLeft size={16} />
            สัปดาห์ก่อน
          </Button>
          <Button size="sm" variant="outline" onClick={onCurrent}>
            สัปดาห์นี้
          </Button>
          <Button size="sm" variant="outline" onClick={onNext}>
            สัปดาห์ถัดไป
            <ChevronRight size={16} />
          </Button>
        </HStack>
      </Flex>

      <Box overflowX="auto" px="4" py="4">
        <SimpleGrid minW={{ base: "940px", lg: "0" }} columns={7} gap="3">
          {weekDays.map((day) => (
            <DayCard
              key={day.date}
              day={day}
              schedule={schedulesByDate.get(day.date)}
              isToday={day.date === todayIso}
            />
          ))}
        </SimpleGrid>
      </Box>
    </Box>
  );
}

function DayCard({ day, schedule, isToday }) {
  const shiftTemplate = schedule?.shiftTemplate;
  const color = getShiftPalette(shiftTemplate);

  return (
    <Box
      borderWidth="1px"
      borderColor={isToday ? "green.400" : "gray.200"}
      bg={shiftTemplate ? `${color}.50` : "gray.50"}
      rounded="md"
      px="3"
      py="3"
      minH="142px"
    >
      <HStack justify="space-between" gap="2">
        <Box>
          <Text fontSize="xs" fontWeight="800" color="gray.600">
            {day.label}
          </Text>
          <Text fontSize="sm" fontWeight="800" color="gray.900">
            {formatDateLabel(day.date)}
          </Text>
        </Box>
        {isToday ? (
          <Badge size="sm" colorPalette="green" variant="solid">
            วันนี้
          </Badge>
        ) : null}
      </HStack>

      <Text fontSize="lg" fontWeight="900" color={shiftTemplate ? `${color}.800` : "gray.500"} mt="4">
        {getThaiShiftLabel(shiftTemplate)}
      </Text>
      <Text fontSize="sm" color="gray.700" mt="1">
        {getScheduleTime(schedule) || "ไม่มีเวลาทำงาน"}
      </Text>
      {schedule?.replacementFor ? (
        <Badge mt="2" colorPalette="purple" variant="subtle">
          แทนกะ {schedule.replacementFor.employeeIdentifier}
        </Badge>
      ) : null}
      {schedule?.note ? (
        <Text fontSize="xs" color="gray.600" mt="2" lineClamp={2}>
          {schedule.note}
        </Text>
      ) : null}
    </Box>
  );
}
