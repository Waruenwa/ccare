"use client";

import {
  AlertOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  CheckOutlined,
  CopyOutlined,
  InfoCircleOutlined,
  LeftOutlined,
  PlusOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  UserAddOutlined,
  UserOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ConfigProvider,
  Flex,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Col,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getCallCenterRole, getRoleHomePath } from "@/lib/roles";

const { Title, Text, Paragraph } = Typography;

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const THAI_DAY_LABELS = [
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
];
const THAI_MONTH_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const THAI_MONTH_FULL = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const WORKING_SHIFT_CODES = ["NORMAL", "OT", "WEEKEND"];
const LEAVE_SHIFT_CODES = [
  "LEAVE",
  "SICK",
  "SICK_LEAVE",
  "PERSONAL_LEAVE",
  "VACATION",
];
const WEEKDAY_OT_START = "17:30";
const WEEKDAY_OT_END = "20:00";
const WEEKEND_START = "08:30";
const WEEKEND_END = "17:30";

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function fromIsoDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function getMonday(date = new Date()) {
  const utcDate = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const day = utcDate.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(utcDate, offset);
}

function getBangkokTodayIso() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(new Date())
    .reduce((accumulator, part) => {
      accumulator[part.type] = part.value;
      return accumulator;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function formatThaiWeekRange(weekStart) {
  const start = fromIsoDate(weekStart);
  const end = addDays(start, 6);
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const startMonth = THAI_MONTH_FULL[start.getUTCMonth()];
  const endMonth = THAI_MONTH_FULL[end.getUTCMonth()];
  const year = end.getUTCFullYear() + 543;

  if (startMonth === endMonth) {
    return `${startDay} - ${endDay} ${startMonth} ${year}`;
  }

  return `${startDay} ${startMonth} - ${endDay} ${endMonth} ${year}`;
}

function formatThaiDateLabel(isoDateStr) {
  const date = fromIsoDate(isoDateStr);
  const day = date.getUTCDate();
  const month = THAI_MONTH_SHORT[date.getUTCMonth()];
  return `${day} ${month}`;
}

function getWeekNumber(isoDateStr) {
  const date = fromIsoDate(isoDateStr);
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

function buildScheduleKey(employeeIdentifier, scheduleDate) {
  return `${employeeIdentifier}__${scheduleDate}`;
}

export default function StaffSchedulePage() {
  return (
    <AuthGuard>
      <ConfigProvider
        theme={{
          token: {
            colorPrimary: "#e53e3e",
            borderRadius: 10,
            colorBgContainer: "#ffffff",
          },
        }}
      >
        <StaffScheduleContent />
      </ConfigProvider>
    </AuthGuard>
  );
}

function StaffScheduleContent() {
  const { user, logout, handleUnauthorized } = useAuth();
  const router = useRouter();
  const [weekStart, setWeekStart] = useState(toIsoDate(getMonday()));
  const [shiftTemplates, setShiftTemplates] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [todaySchedules, setTodaySchedules] = useState([]);
  const [coverage, setCoverage] = useState([]);
  const [scheduleWeek, setScheduleWeek] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const [editingCell, setEditingCell] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [replacementError, setReplacementError] = useState("");
  const [replacementRequest, setReplacementRequest] = useState(null);
  const [replacementEmployeeIdentifier, setReplacementEmployeeIdentifier] =
    useState("");
  const [showAddEmployeeModal, setShowAddEmployeeModal] = useState(false);
  const [newEmployeeIdentifier, setNewEmployeeIdentifier] = useState("");

  const callCenterRole = getCallCenterRole(user);
  const isHead = callCenterRole === "head";

  useEffect(() => {
    if (user && !isHead) {
      router.replace(getRoleHomePath(user));
    }
  }, [isHead, router, user]);

  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_unused, index) => {
        const date = addDays(fromIsoDate(weekStart), index);
        const iso = toIsoDate(date);

        return {
          date: iso,
          label: THAI_DAY_LABELS[index],
          thaiDate: formatThaiDateLabel(iso),
          isWeekend: index >= 5,
        };
      }),
    [weekStart],
  );

  const schedulesByEmployeeDate = useMemo(() => {
    const lookup = new Map();

    schedules.forEach((schedule) => {
      lookup.set(
        buildScheduleKey(schedule.employeeIdentifier, schedule.scheduleDate),
        schedule,
      );
    });

    return lookup;
  }, [schedules]);

  const shiftTemplatesById = useMemo(() => {
    const lookup = new Map();

    shiftTemplates.forEach((shiftTemplate) => {
      lookup.set(shiftTemplate.id, shiftTemplate);
    });

    return lookup;
  }, [shiftTemplates]);

  const shiftTemplatesByCode = useMemo(() => {
    const lookup = new Map();

    shiftTemplates.forEach((shiftTemplate) => {
      lookup.set(shiftTemplate.code, shiftTemplate);
    });

    return lookup;
  }, [shiftTemplates]);

  const isWeekLocked = scheduleWeek?.status === "LOCKED";

  const employees = useMemo(() => {
    const employeeSet = new Set();

    schedules.forEach((schedule) =>
      employeeSet.add(schedule.employeeIdentifier),
    );

    if (newEmployeeIdentifier.trim()) {
      employeeSet.add(newEmployeeIdentifier.trim());
    }

    return Array.from(employeeSet).sort((left, right) =>
      left.localeCompare(right),
    );
  }, [newEmployeeIdentifier, schedules]);

  const shiftCountsSummary = useMemo(() => {
    let normalCount = 0;
    let otCount = 0;
    let leaveCount = 0;
    let offCount = 0;

    employees.forEach((emp) => {
      weekDays.forEach((day) => {
        const schedule = schedulesByEmployeeDate.get(
          buildScheduleKey(emp, day.date),
        );
        const code = schedule?.shiftTemplate?.code;

        if (code === "OT") {
          otCount += 1;
        } else if (LEAVE_SHIFT_CODES.includes(code)) {
          leaveCount += 1;
        } else if (code === "OFF") {
          offCount += 1;
        } else if (day.isWeekend && !code) {
          offCount += 1;
        } else {
          normalCount += 1;
        }
      });
    });

    const totalDays = employees.length * 7;

    return { normalCount, otCount, leaveCount, offCount, totalDays };
  }, [employees, schedulesByEmployeeDate, weekDays]);

  const loadScheduleData = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const bangkokToday = getBangkokTodayIso();
        const currentWeekStart = toIsoDate(
          getMonday(fromIsoDate(bangkokToday)),
        );
        const [
          shiftResult,
          scheduleResult,
          coverageResult,
          weekStatusResult,
          todayScheduleResult,
        ] = await Promise.all([
          api.shiftTemplates({ onUnauthorized: handleUnauthorized }),
          api.schedules({ weekStart }, { onUnauthorized: handleUnauthorized }),
          api.coverage({ weekStart }, { onUnauthorized: handleUnauthorized }),
          api.scheduleWeek(
            { weekStart },
            { onUnauthorized: handleUnauthorized },
          ),
          currentWeekStart === weekStart
            ? Promise.resolve(null)
            : api.schedules(
                { weekStart: currentWeekStart },
                { onUnauthorized: handleUnauthorized },
              ),
        ]);

        setShiftTemplates(shiftResult.shiftTemplates || []);
        setSchedules(scheduleResult.schedules || []);
        setTodaySchedules(
          todayScheduleResult?.schedules || scheduleResult.schedules || [],
        );
        setCoverage(coverageResult.coverage || []);
        setScheduleWeek(weekStatusResult.scheduleWeek || null);
        setError("");
      } catch (requestError) {
        setError(requestError.message || "Unable to load staff schedule");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [handleUnauthorized, weekStart],
  );

  useEffect(() => {
    if (isHead) {
      loadScheduleData();
    }
  }, [isHead, loadScheduleData]);

  function changeWeek(offsetDays) {
    setWeekStart((currentValue) =>
      toIsoDate(addDays(fromIsoDate(currentValue), offsetDays)),
    );
    setNotice("");
  }

  function goToCurrentWeek() {
    setWeekStart(toIsoDate(getMonday()));
    setNotice("");
  }

  async function handleCopyPreviousWeek() {
    setIsCopying(true);
    setError("");
    setNotice("");

    try {
      const result = await api.copyPreviousWeek(weekStart, {
        onUnauthorized: handleUnauthorized,
      });
      setNotice(
        `คัดลอกตารางสำเร็จ ${result.copiedCount || 0} รายการ (ข้าม ${result.skippedCount || 0} รายการ)`,
      );
      await loadScheduleData({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "ไม่สามารถคัดลอกตารางจากสัปดาห์ก่อนได้");
    } finally {
      setIsCopying(false);
    }
  }

  async function handleApproveWeek() {
    setIsApproving(true);
    setError("");
    setNotice("");

    try {
      const result = await api.approveScheduleWeek(weekStart, {
        employeeIdentifiers: employees,
        onUnauthorized: handleUnauthorized,
      });
      setScheduleWeek(result.scheduleWeek || null);
      setNewEmployeeIdentifier("");
      await loadScheduleData({ silent: true });
      setNotice("บันทึกและอนุมัติตารางเวรประจำสัปดาห์เรียบร้อยแล้ว");
    } catch (requestError) {
      setError(requestError.message || "ไม่สามารถบันทึกตารางเวรได้");
    } finally {
      setIsApproving(false);
    }
  }

  async function handlePlannerShiftChange({
    employeeIdentifier,
    scheduleDate,
    schedule,
    shiftCode,
    startTime,
    endTime,
  }) {
    const nextShiftTemplate = shiftTemplatesByCode.get(shiftCode);

    if (isWeekLocked) {
      return;
    }

    if (!nextShiftTemplate) {
      setError(`Shift template ${shiftCode} is not configured in the database`);
      return;
    }

    const previousShiftTemplate =
      schedule?.shiftTemplate ||
      shiftTemplatesById.get(schedule?.shiftTemplateId);
    const previousWasWorking = WORKING_SHIFT_CODES.includes(
      previousShiftTemplate?.code,
    );
    const nextIsLeave = LEAVE_SHIFT_CODES.includes(nextShiftTemplate.code);
    const cellKey = buildScheduleKey(employeeIdentifier, scheduleDate);
    setEditingCell(cellKey);
    setError("");
    setNotice("");

    try {
      const payload = {
        shiftTemplateId: nextShiftTemplate.id,
        startTime,
        endTime,
      };

      if (schedule?.id) {
        await api.updateSchedule(schedule.id, payload, {
          onUnauthorized: handleUnauthorized,
        });
      } else {
        await api.createSchedule(
          {
            employeeIdentifier,
            scheduleDate,
            ...payload,
          },
          { onUnauthorized: handleUnauthorized },
        );
      }

      await loadScheduleData({ silent: true });
    } catch (requestError) {
      setError(requestError.message || "Unable to update schedule");
    } finally {
      setEditingCell("");
    }
  }

  function handleAddEmployeeSubmit(values) {
    if (values.employeeIdentifier?.trim()) {
      setNewEmployeeIdentifier(values.employeeIdentifier.trim());
      setShowAddEmployeeModal(false);
    }
  }
  if (!isHead) {
    return (
      <AppShell user={user} onLogout={logout}>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: "80vh",
          }}
        >
          <Flex vertical align="center">
            <Title level={4}>Access denied</Title>
            <Text type="secondary">
              This page is available to Call Center heads only.
            </Text>
          </Flex>
        </div>
      </AppShell>
    );
  }

  const weekNum = getWeekNumber(weekStart);

  return (
    <AppShell user={user} onLogout={logout}>
      <div
        style={{
          padding: "24px",
          backgroundColor: "#f0f4f3",
          minHeight: "100vh",
        }}
      >
        <Flex
          vertical
          gap="large"
          style={{ width: "100%", maxWidth: 1520, margin: "0 auto" }}
        >
          {/* Header Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
            }}
          >
            <div>
              <Space align="center" size="middle">
                <Title
                  level={3}
                  style={{
                    margin: 0,
                    fontWeight: 900,
                    letterSpacing: "-0.5px",
                  }}
                >
                  จัดตารางเวร รายสัปดาห์
                </Title>
                <Tag
                  color={
                    isWeekLocked
                      ? "error"
                      : scheduleWeek?.status === "APPROVED"
                        ? "success"
                        : "warning"
                  }
                >
                  {scheduleWeek?.status || "DRAFT"}
                </Tag>
              </Space>
              <Text type="secondary" style={{ display: "block", marginTop: 2 }}>
                กำหนดตารางการทำงานของพนักงานรายสัปดาห์
              </Text>
            </div>

            <Space size="middle" wrap>
              <Button
                size="large"
                icon={<CopyOutlined />}
                loading={isCopying}
                disabled={isWeekLocked}
                style={{ borderRadius: 10, fontWeight: 600 }}
                onClick={handleCopyPreviousWeek}
              >
                คัดลอกจากสัปดาห์นี้
              </Button>
              <Button
                size="large"
                type="primary"
                danger
                icon={<SaveOutlined />}
                loading={isApproving}
                disabled={isWeekLocked}
                style={{
                  borderRadius: 10,
                  fontWeight: 700,
                  backgroundColor: "#e53e3e",
                  borderColor: "#e53e3e",
                }}
                onClick={handleApproveWeek}
              >
                บันทึกตาราง
              </Button>
            </Space>
          </div>

          {/* Top 3 Control Cards */}
          <Row gutter={[16, 16]}>
            {/* Card 1: สัปดาห์ปัจจุบัน */}
            <Col xs={24} md={8}>
              <Card
                variant="borderless"
                style={{
                  borderRadius: 16,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                }}
                styles={{ body: { padding: "16px 20px" } }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <Text
                      type="secondary"
                      style={{ fontSize: 12, fontWeight: 600 }}
                    >
                      สัปดาห์ปัจจุบัน
                    </Text>
                    <Title
                      level={4}
                      style={{
                        margin: "2px 0 0 0",
                        fontWeight: 800,
                        color: "#0f172a",
                      }}
                    >
                      {formatThaiWeekRange(weekStart)}
                    </Title>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      (สัปดาห์ที่ {weekNum})
                    </Text>
                  </div>
                  <Space.Compact>
                    <Button
                      icon={<LeftOutlined />}
                      onClick={() => changeWeek(-7)}
                    />
                    <Button
                      icon={<CalendarOutlined />}
                      onClick={goToCurrentWeek}
                      title="สัปดาห์นี้"
                    />
                    <Button
                      icon={<RightOutlined />}
                      onClick={() => changeWeek(7)}
                    />
                  </Space.Compact>
                </div>
              </Card>
            </Col>

            {/* Card 2: เวลาทำงานปกติ */}
            <Col xs={24} md={8}>
              <Card
                variant="borderless"
                style={{
                  borderRadius: 16,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                }}
                styles={{ body: { padding: "16px 20px" } }}
              >
                <Space align="start" size="middle">
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: "50%",
                      backgroundColor: "#e6f4f1",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#0e3734",
                      flexShrink: 0,
                    }}
                  >
                    <InfoCircleOutlined style={{ fontSize: 20 }} />
                  </div>
                  <div>
                    <Text
                      style={{
                        fontWeight: 700,
                        color: "#1f2937",
                        display: "block",
                      }}
                    >
                      เวลาทำงานปกติ 08:30 - 17:30 น.
                    </Text>
                    <Text
                      style={{
                        fontWeight: 700,
                        color: "#15803d",
                        display: "block",
                        marginTop: 2,
                      }}
                    >
                      OT 17:30 - 20:00 น.
                    </Text>
                    <Text
                      type="secondary"
                      style={{ fontSize: 12, marginTop: 4, display: "block" }}
                    >
                      คลิกที่ช่องเพื่อเปลี่ยนแปลงเวลาและรูปแบบเวร
                    </Text>
                  </div>
                </Space>
              </Card>
            </Col>

            {/* Card 3: Shift Legends */}
            <Col xs={24} md={8}>
              <Card
                variant="borderless"
                style={{
                  borderRadius: 16,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                }}
                styles={{ body: { padding: "16px 20px" } }}
              >
                <Row gutter={[12, 12]} style={{ height: "100%" }}>
                  <Col span={12}>
                    <Badge
                      color="#e53e3e"
                      text={
                        <Text style={{ fontWeight: 600, fontSize: 13 }}>
                          ลาป่วย/ลากิจ
                        </Text>
                      }
                    />
                  </Col>
                  <Col span={12}>
                    <Badge
                      color="#15803d"
                      text={
                        <Text style={{ fontWeight: 600, fontSize: 13 }}>
                          OT
                        </Text>
                      }
                    />
                  </Col>
                </Row>
              </Card>
            </Col>
          </Row>

          {/* Alerts */}
          {error ? (
            <Alert
              title={error}
              type="error"
              showIcon
              action={
                <Button size="small" onClick={() => loadScheduleData()}>
                  Retry
                </Button>
              }
            />
          ) : null}
          {notice ? (
            <Alert title={notice} type="success" showIcon closable />
          ) : null}

          {/* Main AntD Unified Schedule Grid */}
          {isLoading ? (
            <Card
              style={{
                borderRadius: 16,
                minHeight: 380,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Spin size="large" description="กำลังโหลดตารางเวร..." />
            </Card>
          ) : (
            <AntdUnifiedScheduleGrid
              employees={employees}
              weekDays={weekDays}
              schedulesByEmployeeDate={schedulesByEmployeeDate}
              shiftTemplatesByCode={shiftTemplatesByCode}
              editingCell={editingCell}
              isLocked={isWeekLocked}
              onShiftChange={handlePlannerShiftChange}
              onAddEmployeeClick={() => setShowAddEmployeeModal(true)}
            />
          )}

          {/* Bottom Dashboard Summary Cards */}
          <Row gutter={[16, 16]}>
            {/* Card 1: สรุป & คำแนะนำ */}
            <Col xs={24} lg={16}>
              <div
                style={{
                  backgroundColor: "#0e3734",
                  color: "#ffffff",
                  padding: "24px",
                  borderRadius: 20,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                }}
              >
                <Row gutter={[24, 24]}>
                  {/* Col 1: คำแนะนำ */}
                  <Col xs={24} sm={8}>
                    <Flex vertical gap="small" style={{ width: "100%" }}>
                      <Space>
                        <InfoCircleOutlined
                          style={{ color: "#ffffff", fontSize: 16 }}
                        />
                        <Text
                          style={{
                            color: "#ffffff",
                            fontWeight: 700,
                            fontSize: 14,
                          }}
                        >
                          คำแนะนำการใช้งาน
                        </Text>
                      </Space>
                      <div style={{ marginTop: 8 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <CheckCircleFilled
                            style={{ color: "#4ade80", marginTop: 3 }}
                          />
                          <Text
                            style={{
                              color: "#e2e8f0",
                              fontSize: 12,
                              lineHeight: "1.4",
                            }}
                          >
                            คลิกที่ช่องเพื่อเปลี่ยนแปลงเวลา หรือสถานะการทำงาน
                          </Text>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <CheckCircleFilled
                            style={{ color: "#4ade80", marginTop: 3 }}
                          />
                          <Text
                            style={{
                              color: "#e2e8f0",
                              fontSize: 12,
                              lineHeight: "1.4",
                            }}
                          >
                            เลือกเวร OT หรือ วันหยุด ได้ในแต่ละวันของพนักงาน
                          </Text>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 8,
                          }}
                        >
                          <CheckCircleFilled
                            style={{ color: "#4ade80", marginTop: 3 }}
                          />
                          <Text
                            style={{
                              color: "#e2e8f0",
                              fontSize: 12,
                              lineHeight: "1.4",
                            }}
                          >
                            กดปุ่มคัดลอกจากสัปดาห์นี้เพื่อใช้งานสัปดาห์ถัดไป
                          </Text>
                        </div>
                      </div>
                    </Flex>
                  </Col>

                  {/* Col 2: สรุปประเภทเวร */}
                  <Col xs={24} sm={8}>
                    <Flex vertical gap="small" style={{ width: "100%" }}>
                      <Text
                        style={{
                          color: "#ffffff",
                          fontWeight: 700,
                          fontSize: 14,
                        }}
                      >
                        สรุปประเภทเวร
                      </Text>
                      <div style={{ marginTop: 8 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 6,
                          }}
                        >
                          <Space size={6}>
                            <Badge color="#4ade80" />
                            <Text style={{ color: "#e2e8f0", fontSize: 12 }}>
                              ปกติ (08:30-17:30)
                            </Text>
                          </Space>
                          <Text
                            style={{
                              color: "#ffffff",
                              fontWeight: 700,
                              fontSize: 12,
                            }}
                          >
                            {shiftCountsSummary.normalCount} วัน
                          </Text>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 6,
                          }}
                        >
                          <Space size={6}>
                            <Badge color="#15803d" />
                            <Text style={{ color: "#e2e8f0", fontSize: 12 }}>
                              OT (17:30-20:00)
                            </Text>
                          </Space>
                          <Text
                            style={{
                              color: "#ffffff",
                              fontWeight: 700,
                              fontSize: 12,
                            }}
                          >
                            {shiftCountsSummary.otCount} วัน
                          </Text>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 6,
                          }}
                        >
                          <Space size={6}>
                            <Badge color="#f87171" />
                            <Text style={{ color: "#e2e8f0", fontSize: 12 }}>
                              ลาป่วย/ลากิจ
                            </Text>
                          </Space>
                          <Text
                            style={{
                              color: "#ffffff",
                              fontWeight: 700,
                              fontSize: 12,
                            }}
                          >
                            {shiftCountsSummary.leaveCount} วัน
                          </Text>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                          }}
                        >
                          <Space size={6}>
                            <Badge color="#94a3b8" />
                            <Text style={{ color: "#e2e8f0", fontSize: 12 }}>
                              วันหยุด
                            </Text>
                          </Space>
                          <Text
                            style={{
                              color: "#ffffff",
                              fontWeight: 700,
                              fontSize: 12,
                            }}
                          >
                            {shiftCountsSummary.offCount} วัน
                          </Text>
                        </div>
                      </div>
                    </Flex>
                  </Col>

                  {/* Col 3: Donut Chart Progress */}
                  <Col
                    xs={24}
                    sm={8}
                    style={{
                      display: "flex",
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <div style={{ textAlign: "center" }}>
                      <Progress
                        type="dashboard"
                        percent={Math.round(
                          (shiftCountsSummary.normalCount /
                            (shiftCountsSummary.totalDays || 1)) *
                            100,
                        )}
                        strokeColor={{
                          "0%": "#4ade80",
                          "100%": "#e53e3e",
                        }}
                        railColor="#164e48"
                        size={96}
                        format={() => (
                          <div style={{ color: "#ffffff" }}>
                            <div style={{ fontSize: 10, color: "#94a3b8" }}>
                              รวม
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 800 }}>
                              {shiftCountsSummary.totalDays} วัน
                            </div>
                          </div>
                        )}
                      />
                    </div>
                  </Col>
                </Row>
              </div>
            </Col>

            {/* Card 2: คัดลอกจากสัปดาห์นี้ */}
            <Col xs={24} lg={8}>
              <div
                style={{
                  backgroundColor: "#0e3734",
                  color: "#ffffff",
                  padding: "24px",
                  borderRadius: 20,
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Flex vertical gap="small" style={{ maxWidth: "60%" }}>
                  <Space>
                    <CopyOutlined style={{ color: "#ffffff" }} />
                    <Text
                      style={{
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: 14,
                      }}
                    >
                      คัดลอกจากสัปดาห์นี้
                    </Text>
                  </Space>
                  <Text
                    style={{
                      color: "#cbd5e1",
                      fontSize: 12,
                      lineHeight: "1.4",
                    }}
                  >
                    คัดลอกตารางเวรสัปดาห์นี้ไปยังสัปดาห์ถัดไป
                  </Text>
                  <Button
                    type="default"
                    ghost
                    style={{
                      borderRadius: 8,
                      borderColor: "rgba(255,255,255,0.4)",
                      color: "#ffffff",
                      marginTop: 8,
                    }}
                    loading={isCopying}
                    disabled={isWeekLocked}
                    onClick={handleCopyPreviousWeek}
                  >
                    คัดลอกเลย
                  </Button>
                </Flex>

                {/* Styled Calendar Illustration */}
                <div
                  style={{
                    width: 80,
                    height: 80,
                    backgroundColor: "#ffffff",
                    borderRadius: 16,
                    padding: 8,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      backgroundColor: "#e53e3e",
                      height: 16,
                      borderRadius: "8px 8px 0 0",
                      margin: "-8px -8px 0 -8px",
                    }}
                  />
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, 1fr)",
                      gap: 3,
                      marginTop: 6,
                    }}
                  >
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#e53e3e",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                    <div
                      style={{
                        height: 6,
                        backgroundColor: "#cbd5e1",
                        borderRadius: 2,
                      }}
                    />
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      bottom: -4,
                      right: -4,
                      backgroundColor: "#0e3734",
                      borderRadius: "50%",
                      width: 26,
                      height: 26,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "2px solid #ffffff",
                    }}
                  >
                    <CalendarOutlined
                      style={{ color: "#ffffff", fontSize: 12 }}
                    />
                  </div>
                </div>
              </div>
            </Col>
          </Row>
        </Flex>

        {/* Modal: Add Employee */}
        <Modal
          title="เพิ่มพนักงานในตารางเวร"
          open={showAddEmployeeModal}
          onCancel={() => setShowAddEmployeeModal(false)}
          footer={null}
          centered
        >
          <Form layout="vertical" onFinish={handleAddEmployeeSubmit}>
            <Form.Item
              name="employeeIdentifier"
              label="Employee ID / Username"
              rules={[
                {
                  required: true,
                  message: "กรุณากรอก Employee ID หรือ Username",
                },
              ]}
            >
              <Input
                placeholder="เช่น kanya.p หรือ EMP001"
                autoFocus
                size="large"
              />
            </Form.Item>
            <div
              style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}
            >
              <Button onClick={() => setShowAddEmployeeModal(false)}>
                ยกเลิก
              </Button>
              <Button type="primary" danger htmlType="submit">
                เพิ่มพนักงาน
              </Button>
            </div>
          </Form>
        </Modal>
      </div>
    </AppShell>
  );
}

/* AntD Main Schedule Grid Component */
function AntdUnifiedScheduleGrid({
  employees,
  weekDays,
  schedulesByEmployeeDate,
  shiftTemplatesByCode,
  editingCell,
  isLocked,
  onShiftChange,
  onAddEmployeeClick,
}) {
  if (employees.length === 0) {
    return (
      <Card
        style={{
          borderRadius: 16,
          minHeight: 280,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Space direction="vertical" align="center">
          <Text style={{ fontWeight: 800, fontSize: 16 }}>
            ยังไม่มีพนักงานในตารางเวร
          </Text>
          <Button
            type="primary"
            danger
            icon={<UserAddOutlined />}
            onClick={onAddEmployeeClick}
          >
            เพิ่มพนักงานรายแรก
          </Button>
        </Space>
      </Card>
    );
  }

  const gridColumnsTemplate = `220px repeat(7, minmax(138px, 1fr))`;

  return (
    <Card
      variant="borderless"
      style={{
        borderRadius: 16,
        boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
        overflow: "hidden",
      }}
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 1180 }}>
          {/* Header Row */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: gridColumnsTemplate,
              backgroundColor: "#f8fafc",
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            <div
              style={{ padding: "14px 16px", borderRight: "1px solid #e2e8f0" }}
            >
              <Text
                style={{
                  fontWeight: 800,
                  fontSize: 12,
                  color: "#475569",
                  letterSpacing: "0.5px",
                }}
              >
                พนักงาน
              </Text>
            </div>
            {weekDays.map((day) => (
              <div
                key={day.date}
                style={{
                  padding: "12px",
                  borderRight: "1px solid #e2e8f0",
                  textAlign: "center",
                }}
              >
                <Text
                  style={{
                    fontWeight: 800,
                    fontSize: 13,
                    color: "#1e293b",
                    display: "block",
                  }}
                >
                  {day.label}
                </Text>
                <Text
                  type="secondary"
                  style={{ fontSize: 11, fontWeight: 600 }}
                >
                  {day.thaiDate}
                </Text>
              </div>
            ))}
          </div>

          {/* Employee Rows */}
          {employees.map((employeeIdentifier) => (
            <div
              key={employeeIdentifier}
              style={{
                display: "grid",
                gridTemplateColumns: gridColumnsTemplate,
                borderBottom: "1px solid #f1f5f9",
              }}
            >
              {/* Employee info cell */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 16px",
                  borderRight: "1px solid #e2e8f0",
                  backgroundColor: "#ffffff",
                }}
              >
                <Avatar
                  style={{
                    backgroundColor: "#0e3734",
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                  size={38}
                >
                  {employeeIdentifier.charAt(0).toUpperCase()}
                </Avatar>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Text
                    style={{
                      fontWeight: 700,
                      fontSize: 14,
                      color: "#0f172a",
                      display: "block",
                    }}
                    ellipsis
                  >
                    {employeeIdentifier}
                  </Text>
                  <Text
                    type="secondary"
                    style={{ fontSize: 11, display: "block" }}
                  >
                    เจ้าหน้าที่
                  </Text>
                </div>
              </div>

              {/* Day cells (Mon-Sun) */}
              {weekDays.map((day) => {
                const schedule = schedulesByEmployeeDate.get(
                  buildScheduleKey(employeeIdentifier, day.date),
                );
                const isEditing =
                  editingCell ===
                  buildScheduleKey(employeeIdentifier, day.date);

                return (
                  <AntdShiftSelectCell
                    key={day.date}
                    employeeIdentifier={employeeIdentifier}
                    day={day}
                    schedule={schedule}
                    isEditing={isEditing}
                    isLocked={isLocked}
                    onShiftChange={onShiftChange}
                  />
                );
              })}
            </div>
          ))}

          {/* Bottom Action Footer Row */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: gridColumnsTemplate,
              backgroundColor: "#f8fafc",
            }}
          >
            <div
              style={{ padding: "10px 16px", borderRight: "1px solid #e2e8f0" }}
            >
              <Button
                type="link"
                danger
                icon={<PlusOutlined />}
                style={{
                  padding: 0,
                  fontWeight: 700,
                  fontSize: 12,
                  color: "#e53e3e",
                }}
                onClick={onAddEmployeeClick}
              >
                เพิ่มพนักงาน
              </Button>
            </div>
            {weekDays.map((day) => (
              <div
                key={day.date}
                style={{
                  padding: "10px 12px",
                  borderRight: "1px solid #e2e8f0",
                  textAlign: "center",
                }}
              >
                <Button
                  type="link"
                  danger
                  icon={<PlusOutlined />}
                  style={{
                    padding: 0,
                    fontWeight: 700,
                    fontSize: 12,
                    color: "#e53e3e",
                  }}
                  onClick={onAddEmployeeClick}
                >
                  เพิ่มเวร
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

/* AntD Interactive Shift Cell with Strict Sidebar Palette Select */
function AntdShiftSelectCell({
  employeeIdentifier,
  day,
  schedule,
  isEditing,
  isLocked,
  onShiftChange,
}) {
  const code = schedule?.shiftTemplate?.code;
  const isLeave = LEAVE_SHIFT_CODES.includes(code);
  const isOt = code === "OT";
  const isOff = code === "OFF" || (day.isWeekend && !code);
  const isWeekendShift = code === "WEEKEND";

  let selectValue = "NORMAL";
  if (isOt) selectValue = "OT";
  else if (isWeekendShift) selectValue = "WEEKEND";
  else if (isOff) selectValue = "OFF";
  else if (isLeave) selectValue = code || "LEAVE";

  function handleSelectChange(val) {
    if (val === "NORMAL") {
      onShiftChange({
        employeeIdentifier,
        scheduleDate: day.date,
        schedule,
        shiftCode: "NORMAL",
        startTime: null,
        endTime: null,
      });
    } else if (val === "OT") {
      onShiftChange({
        employeeIdentifier,
        scheduleDate: day.date,
        schedule,
        shiftCode: "OT",
        startTime: WEEKDAY_OT_START,
        endTime: WEEKDAY_OT_END,
      });
    } else if (val === "OFF") {
      onShiftChange({
        employeeIdentifier,
        scheduleDate: day.date,
        schedule,
        shiftCode: "OFF",
        startTime: null,
        endTime: null,
      });
    } else if (
      val === "LEAVE" ||
      val === "SICK" ||
      val === "PERSONAL_LEAVE" ||
      val === "SICK_LEAVE"
    ) {
      onShiftChange({
        employeeIdentifier,
        scheduleDate: day.date,
        schedule,
        shiftCode: val,
        startTime: null,
        endTime: null,
      });
    } else if (val === "WEEKEND") {
      onShiftChange({
        employeeIdentifier,
        scheduleDate: day.date,
        schedule,
        shiftCode: "WEEKEND",
        startTime: WEEKEND_START,
        endTime: WEEKEND_END,
      });
    }
  }

  // Light Mint Green Palette matching theme (#0e3734 dark teal, #15803d green OT, #e53e3e red leave, #f8fafc slate)
  let boxBg = "#ffffff";
  let boxBorder = "#e2e8f0";

  if (isOt || isWeekendShift) {
    boxBg = "#f0fdf4";
    boxBorder = "#86efac";
  } else if (isLeave) {
    boxBg = "#fff5f5";
    boxBorder = "#fca5a5";
  } else if (isOff) {
    boxBg = "#f8fafc";
    boxBorder = "#cbd5e1";
  }

  return (
    <div
      style={{
        padding: "10px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRight: "1px solid #e2e8f0",
        backgroundColor: "#ffffff",
      }}
    >
      <div
        style={{
          width: "100%",
          backgroundColor: boxBg,
          border: `1px solid ${boxBorder}`,
          borderRadius: 10,
          padding: "4px 6px",
          position: "relative",
          transition: "all 0.2s ease-in-out",
        }}
      >
        {isEditing ? (
          <div
            style={{
              height: 44,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Spin size="small" />
          </div>
        ) : (
          <Select
            value={selectValue}
            disabled={isLocked}
            onChange={handleSelectChange}
            variant="borderless"
            style={{ width: "100%" }}
            popupMatchSelectWidth={220}
            options={[
              {
                value: "NORMAL",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#e6f4f1",
                        color: "#0e3734",
                        borderColor: "#b2dfdb",
                      }}
                    >
                      ปกติ
                    </Tag>
                    <Text style={{ fontSize: 12 }}>08:30 - 17:30 น.</Text>
                  </Space>
                ),
              },
              {
                value: "OT",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#dcfce7",
                        color: "#15803d",
                        borderColor: "#86efac",
                      }}
                    >
                      OT
                    </Tag>
                    <Text style={{ fontSize: 12 }}>17:30 - 20:00 น.</Text>
                  </Space>
                ),
              },
              {
                value: "OFF",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#f1f5f9",
                        color: "#64748b",
                        borderColor: "#cbd5e1",
                      }}
                    >
                      วันหยุด
                    </Tag>
                    <Text style={{ fontSize: 12 }}>ไม่จัดเวร</Text>
                  </Space>
                ),
              },
              {
                value: "LEAVE",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#fff5f5",
                        color: "#c53030",
                        borderColor: "#fca5a5",
                      }}
                    >
                      ลากิจ
                    </Tag>
                    <Text style={{ fontSize: 12 }}>ไม่ปฏิบัติงาน</Text>
                  </Space>
                ),
              },
              {
                value: "SICK",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#fff5f5",
                        color: "#c53030",
                        borderColor: "#fca5a5",
                      }}
                    >
                      ลาป่วย
                    </Tag>
                    <Text style={{ fontSize: 12 }}>มีใบรับรองแพทย์</Text>
                  </Space>
                ),
              },
              {
                value: "WEEKEND",
                label: (
                  <Space>
                    <Tag
                      style={{
                        backgroundColor: "#e6f4f1",
                        color: "#0e3734",
                        borderColor: "#b2dfdb",
                      }}
                    >
                      เวร ส.-อา.
                    </Tag>
                    <Text style={{ fontSize: 12 }}>08:30 - 17:30 น.</Text>
                  </Space>
                ),
              },
            ]}
            labelRender={() => {
              if (isLeave) {
                return (
                  <div
                    style={{
                      textAlign: "center",
                      width: "100%",
                      padding: "4px 0",
                    }}
                  >
                    <Space size={4} style={{ color: "#c53030" }}>
                      <WarningOutlined />
                      <Text
                        style={{
                          fontWeight: 700,
                          fontSize: 12,
                          color: "#c53030",
                        }}
                      >
                        {code === "SICK" || code === "SICK_LEAVE"
                          ? "ลาป่วย"
                          : "ลากิจ"}
                      </Text>
                    </Space>
                  </div>
                );
              }

              if (isOff) {
                return (
                  <div
                    style={{
                      textAlign: "center",
                      width: "100%",
                      padding: "4px 0",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: "#94a3b8",
                        display: "block",
                      }}
                    >
                      -
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        color: "#64748b",
                        fontWeight: 600,
                      }}
                    >
                      วันหยุด
                    </Text>
                  </div>
                );
              }

              if (isOt) {
                return (
                  <div
                    style={{
                      textAlign: "center",
                      width: "100%",
                      padding: "4px 0",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: "#15803d",
                        display: "block",
                      }}
                    >
                      17:30-20:00
                    </Text>
                    <Tag
                      style={{
                        margin: 0,
                        fontSize: 10,
                        lineHeight: "14px",
                        padding: "0 6px",
                        backgroundColor: "#dcfce7",
                        color: "#15803d",
                        borderColor: "#86efac",
                      }}
                    >
                      OT
                    </Tag>
                  </div>
                );
              }

              if (isWeekendShift) {
                return (
                  <div
                    style={{
                      textAlign: "center",
                      width: "100%",
                      padding: "4px 0",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: "#0e3734",
                        display: "block",
                      }}
                    >
                      08:30-17:30
                    </Text>
                    <Tag
                      style={{
                        margin: 0,
                        fontSize: 10,
                        lineHeight: "14px",
                        padding: "0 6px",
                        backgroundColor: "#e6f4f1",
                        color: "#0e3734",
                        borderColor: "#b2dfdb",
                      }}
                    >
                      ส.-อา.
                    </Tag>
                  </div>
                );
              }

              return (
                <div
                  style={{
                    textAlign: "center",
                    width: "100%",
                    padding: "4px 0",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#1e293b",
                      display: "block",
                    }}
                  >
                    08:30-17:30
                  </Text>
                  <Text style={{ fontSize: 11, color: "#64748b" }}>ปกติ</Text>
                </div>
              );
            }}
          />
        )}
      </div>
    </div>
  );
}
