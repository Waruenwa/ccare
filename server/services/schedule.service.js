const scheduleModel = require("../model/schedule.model");

const AVAILABILITY_STATUSES = ["AVAILABLE", "BREAK", "OFFLINE"];
const NORMAL_START = "08:30";
const NORMAL_END = "17:30";
const EVENING_START = "17:30";
const EVENING_END = "20:00";
const LEAVE_SHIFT_CODES = ["LEAVE", "SICK", "SICK_LEAVE", "PERSONAL_LEAVE", "VACATION"];
const WORKING_SHIFT_CODES = ["NORMAL", "OT", "WEEKEND"];
const LOCKED_STATUS = "LOCKED";
const COVERAGE_REQUIREMENTS = {
  minWeekdayNormal: 1,
  requiredOtDays: [1, 2, 3, 4, 5],
  requiredWeekendDays: [0, 6],
  minWeekendStaff: 1,
};

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeEmployeeIdentifier(value) {
  const employeeIdentifier = String(value || "").trim();

  if (!employeeIdentifier) {
    throw createHttpError(400, "employeeIdentifier is required");
  }

  return employeeIdentifier;
}

function parseBigIntId(value, fieldName = "id") {
  const rawValue = String(value || "").trim();

  if (!/^\d+$/.test(rawValue)) {
    throw createHttpError(400, `${fieldName} is invalid`);
  }

  return BigInt(rawValue);
}

function parseIsoDate(value, fieldName = "date") {
  const rawValue = String(value || "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
    throw createHttpError(400, `${fieldName} must be YYYY-MM-DD`);
  }

  const date = new Date(`${rawValue}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== rawValue) {
    throw createHttpError(400, `${fieldName} must be a valid date`);
  }

  return date;
}

function getWeekRange(weekStartValue) {
  const startDate = parseIsoDate(weekStartValue, "weekStart");

  if (startDate.getUTCDay() !== 1) {
    throw createHttpError(400, "weekStart must be a Monday");
  }

  const endDate = new Date(startDate.getTime() + 6 * 86400000);

  return {
    startDate,
    endDate,
  };
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function getWeekStartFromDate(date) {
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(date, offset);
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function getUtcDay(value) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : parseIsoDate(value, "scheduleDate");
  return date.getUTCDay();
}

function isWeekday(value) {
  const day = getUtcDay(value);
  return day >= 1 && day <= 5;
}

function parseTimeToMinutes(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);

  if (hours > 23 || minutes > 59) {
    return null;
  }

  return hours * 60 + minutes;
}

function normalizeOptionalTime(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }

  const rawValue = String(value || "").trim();

  if (!rawValue) {
    return null;
  }

  if (parseTimeToMinutes(rawValue) === null) {
    throw createHttpError(400, `${fieldName} must be HH:mm`);
  }

  return rawValue;
}

function normalizeOptionalNote(value) {
  if (value === undefined) {
    return undefined;
  }

  const note = String(value || "").trim();

  return note || null;
}

function getBangkokDateAndMinute(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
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

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minuteOfDay: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function getScheduleDateValue(schedule) {
  return schedule?.scheduleDate || schedule?.schedule_date || null;
}

function getEffectiveScheduleWindow(schedule) {
  const shiftTemplate = schedule?.shiftTemplate;
  let startTime = schedule?.startTime || shiftTemplate?.startTime;
  let endTime = schedule?.endTime || shiftTemplate?.endTime;

  if (shiftTemplate?.code === "OT" && isWeekday(getScheduleDateValue(schedule))) {
    startTime = NORMAL_START;
    endTime = endTime || EVENING_END;
  }

  return {
    startMinute: parseTimeToMinutes(startTime),
    endMinute: parseTimeToMinutes(endTime),
  };
}

function assertCanSetAvailable(schedule, now = new Date()) {
  if (!schedule) {
    throw createHttpError(409, "No schedule is assigned for today");
  }

  const shiftTemplate = schedule.shiftTemplate;

  if (!shiftTemplate || !shiftTemplate.canReceiveWork) {
    throw createHttpError(409, "Assigned shift cannot receive work");
  }

  const { startMinute, endMinute } = getEffectiveScheduleWindow(schedule);

  if (startMinute === null || endMinute === null) {
    throw createHttpError(409, "Assigned shift has no working hours");
  }

  const { minuteOfDay } = getBangkokDateAndMinute(now);

  if (minuteOfDay < startMinute || minuteOfDay > endMinute) {
    throw createHttpError(409, "Current time is outside assigned shift hours");
  }
}

function buildImplicitNormalSchedule({ employeeIdentifier, scheduleDate, normalShiftTemplate }) {
  return {
    id: null,
    employeeIdentifier,
    shiftTemplateId: normalShiftTemplate.id,
    scheduleDate,
    startTime: NORMAL_START,
    endTime: NORMAL_END,
    note: "",
    replacementForScheduleId: null,
    replacementFor: null,
    replacements: [],
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    shiftTemplate: {
      ...normalShiftTemplate,
      startTime: NORMAL_START,
      endTime: NORMAL_END,
    },
    isImplicit: true,
  };
}

async function getNormalShiftTemplate() {
  const shiftTemplates = await getActiveShiftTemplates();
  const normalShiftTemplate = shiftTemplates.find((template) => template.code === "NORMAL");

  if (!normalShiftTemplate) {
    throw createHttpError(500, "NORMAL shift template is not configured");
  }

  return normalShiftTemplate;
}

async function addImplicitWeekdayNormalSchedules({ schedules, startDate, endDate, employeeIdentifier }) {
  const normalShiftTemplate = await getNormalShiftTemplate();
  const employees = employeeIdentifier
    ? [employeeIdentifier]
    : await scheduleModel.findKnownEmployeeIdentifiers({ startDate, endDate });
  const lookup = new Set(
    schedules.map((schedule) => `${schedule.employeeIdentifier}__${schedule.scheduleDate}`)
  );
  const augmentedSchedules = [...schedules];

  employees.forEach((employee) => {
    for (let date = new Date(startDate.getTime()); date <= endDate; date = addDays(date, 1)) {
      if (!isWeekday(date)) {
        continue;
      }

      const scheduleDate = formatDate(date);
      const key = `${employee}__${scheduleDate}`;

      if (!lookup.has(key)) {
        augmentedSchedules.push(
          buildImplicitNormalSchedule({
            employeeIdentifier: employee,
            scheduleDate,
            normalShiftTemplate,
          })
        );
        lookup.add(key);
      }
    }
  });

  return augmentedSchedules.sort(
    (left, right) =>
      left.scheduleDate.localeCompare(right.scheduleDate) ||
      left.employeeIdentifier.localeCompare(right.employeeIdentifier)
  );
}

async function findEffectiveScheduleByEmployeeAndDate({ employeeIdentifier, scheduleDate }) {
  const schedule = await scheduleModel.findScheduleByEmployeeAndDate({
    employeeIdentifier,
    scheduleDate,
  });

  if (schedule || !isWeekday(scheduleDate)) {
    return schedule;
  }

  const normalShiftTemplate = await scheduleModel.findActiveShiftTemplateByCode("NORMAL");

  if (!normalShiftTemplate) {
    throw createHttpError(500, "NORMAL shift template is not configured");
  }

  return {
    employeeIdentifier,
    scheduleDate,
    startTime: NORMAL_START,
    endTime: NORMAL_END,
    shiftTemplate: {
      code: normalShiftTemplate.code,
      startTime: normalShiftTemplate.startTime,
      endTime: normalShiftTemplate.endTime,
      canReceiveWork: normalShiftTemplate.canReceiveWork,
    },
  };
}

async function validateActiveShiftTemplate(shiftTemplateId) {
  const shiftTemplate = await scheduleModel.findActiveShiftTemplateById(shiftTemplateId);

  if (!shiftTemplate) {
    throw createHttpError(400, "shiftTemplateId must reference an active shift template");
  }

  return shiftTemplate;
}

async function getActiveShiftTemplates() {
  return scheduleModel.findActiveShiftTemplates();
}

async function getSchedules({ weekStart, employeeIdentifier }) {
  const { startDate, endDate } = getWeekRange(weekStart);
  const schedules = await scheduleModel.findSchedulesInRange({
    startDate,
    endDate,
    employeeIdentifier,
  });

  return addImplicitWeekdayNormalSchedules({
    schedules,
    startDate,
    endDate,
    employeeIdentifier,
  });
}

async function assertWeekEditable(scheduleDate) {
  const weekStartDate = getWeekStartFromDate(scheduleDate);
  const scheduleWeek = await scheduleModel.findRawScheduleWeek(weekStartDate);

  if (scheduleWeek?.status === LOCKED_STATUS) {
    throw createHttpError(409, "This schedule week is locked");
  }

  return weekStartDate;
}

async function markWeekDraftAfterEdit(weekStartDate) {
  await scheduleModel.markWeekDraft(weekStartDate);
}

function normalizeScheduleDetails({ startTime, endTime, note, replacementForScheduleId }) {
  return {
    startTime: normalizeOptionalTime(startTime, "startTime"),
    endTime: normalizeOptionalTime(endTime, "endTime"),
    note: normalizeOptionalNote(note),
    replacementForScheduleId:
      replacementForScheduleId === undefined
        ? undefined
        : replacementForScheduleId
          ? parseBigIntId(replacementForScheduleId, "replacementForScheduleId")
          : null,
  };
}

async function createSchedule({
  employeeIdentifier,
  shiftTemplateId,
  scheduleDate,
  startTime,
  endTime,
  note,
  replacementForScheduleId,
  createdBy,
}) {
  const normalizedEmployeeIdentifier = normalizeEmployeeIdentifier(employeeIdentifier);
  const parsedScheduleDate = parseIsoDate(scheduleDate, "scheduleDate");
  const parsedShiftTemplateId = parseBigIntId(shiftTemplateId, "shiftTemplateId");
  const details = normalizeScheduleDetails({
    startTime,
    endTime,
    note,
    replacementForScheduleId,
  });

  await validateActiveShiftTemplate(parsedShiftTemplateId);
  const weekStartDate = await assertWeekEditable(parsedScheduleDate);

  const existingSchedule = await scheduleModel.findScheduleByEmployeeAndDate({
    employeeIdentifier: normalizedEmployeeIdentifier,
    scheduleDate: parsedScheduleDate,
  });

  if (existingSchedule) {
    throw createHttpError(409, "Schedule already exists for this employee and date");
  }

  try {
    if (details.replacementForScheduleId) {
      const originalSchedule = await scheduleModel.findScheduleById(details.replacementForScheduleId);

      if (!originalSchedule || formatDate(originalSchedule.scheduleDate) !== scheduleDate) {
        throw createHttpError(400, "Replacement must reference a schedule on the same date");
      }
    }

    const schedule = await scheduleModel.createSchedule({
      employeeIdentifier: normalizedEmployeeIdentifier,
      shiftTemplateId: parsedShiftTemplateId,
      scheduleDate: parsedScheduleDate,
      ...details,
      createdBy,
    });
    await markWeekDraftAfterEdit(weekStartDate);

    return schedule;
  } catch (error) {
    if (error.code === "P2002") {
      throw createHttpError(409, "Schedule already exists for this employee and date");
    }

    throw error;
  }
}

async function updateSchedule({
  id,
  employeeIdentifier,
  shiftTemplateId,
  scheduleDate,
  startTime,
  endTime,
  note,
  replacementForScheduleId,
  updatedBy,
}) {
  const parsedId = parseBigIntId(id);
  const parsedShiftTemplateId =
    shiftTemplateId === undefined ? null : parseBigIntId(shiftTemplateId, "shiftTemplateId");
  const normalizedEmployeeIdentifier =
    employeeIdentifier === undefined ? "" : normalizeEmployeeIdentifier(employeeIdentifier);
  const parsedScheduleDate =
    scheduleDate === undefined ? null : parseIsoDate(scheduleDate, "scheduleDate");
  const details = normalizeScheduleDetails({
    startTime,
    endTime,
    note,
    replacementForScheduleId,
  });

  if (
    !parsedShiftTemplateId &&
    !normalizedEmployeeIdentifier &&
    !parsedScheduleDate &&
    startTime === undefined &&
    endTime === undefined &&
    note === undefined &&
    replacementForScheduleId === undefined
  ) {
    throw createHttpError(400, "At least one schedule field is required");
  }

  if (parsedShiftTemplateId) {
    await validateActiveShiftTemplate(parsedShiftTemplateId);
  }

  try {
    const existingSchedule = await scheduleModel.findScheduleById(parsedId);

    if (!existingSchedule) {
      throw createHttpError(404, "Schedule not found");
    }

    const targetScheduleDate = parsedScheduleDate || existingSchedule.scheduleDate;
    const weekStartDate = await assertWeekEditable(targetScheduleDate);

    if (details.replacementForScheduleId) {
      const originalSchedule = await scheduleModel.findScheduleById(details.replacementForScheduleId);

      if (!originalSchedule || formatDate(originalSchedule.scheduleDate) !== formatDate(targetScheduleDate)) {
        throw createHttpError(400, "Replacement must reference a schedule on the same date");
      }
    }

    const schedule = await scheduleModel.updateSchedule({
      id: parsedId,
      employeeIdentifier: normalizedEmployeeIdentifier,
      shiftTemplateId: parsedShiftTemplateId,
      scheduleDate: parsedScheduleDate,
      ...details,
      updatedBy,
    });
    await markWeekDraftAfterEdit(weekStartDate);

    return schedule;
  } catch (error) {
    if (error.code === "P2002") {
      throw createHttpError(409, "Schedule already exists for this employee and date");
    }

    if (error.code === "P2025") {
      throw createHttpError(404, "Schedule not found");
    }

    throw error;
  }
}

async function copyPreviousWeekSchedules({ targetWeekStart, createdBy }) {
  const { startDate: targetStartDate } = getWeekRange(targetWeekStart);
  const previousWeekStart = addDays(targetStartDate, -7);
  const previousWeekEnd = addDays(targetStartDate, -1);
  const weekStartDate = await assertWeekEditable(targetStartDate);

  const result = await scheduleModel.copyPreviousWeekSchedules({
    previousWeekStart,
    previousWeekEnd,
    targetWeekStart: targetStartDate,
    createdBy,
  });
  await markWeekDraftAfterEdit(weekStartDate);

  return result;
}

function normalizeEmployeeIdentifiers(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return Array.from(
    new Set(
      values
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  ).sort((left, right) => left.localeCompare(right));
}

async function materializeWeekSchedules({
  weekStart,
  employeeIdentifiers,
  createdBy,
}) {
  const { startDate, endDate } = getWeekRange(weekStart);
  const weekStartDate = await assertWeekEditable(startDate);
  const employees = normalizeEmployeeIdentifiers(employeeIdentifiers);

  if (employees.length === 0) {
    return { createdCount: 0, skippedCount: 0 };
  }

  const [normalShiftTemplate, offShiftTemplate] = await Promise.all([
    scheduleModel.findActiveShiftTemplateByCode("NORMAL"),
    scheduleModel.findActiveShiftTemplateByCode("OFF"),
  ]);

  if (!normalShiftTemplate) {
    throw createHttpError(500, "NORMAL shift template is not configured");
  }

  if (!offShiftTemplate) {
    throw createHttpError(500, "OFF shift template is not configured");
  }

  const result = await scheduleModel.createMissingWeekSchedules({
    startDate,
    endDate,
    employeeIdentifiers: employees,
    weekdayShiftTemplateId: normalShiftTemplate.id,
    weekendShiftTemplateId: offShiftTemplate.id,
    createdBy,
  });

  await markWeekDraftAfterEdit(weekStartDate);

  return result;
}

async function getAvailability({ status }) {
  const normalizedStatus = status ? String(status).trim().toUpperCase() : "";

  if (normalizedStatus && !AVAILABILITY_STATUSES.includes(normalizedStatus)) {
    throw createHttpError(400, "status is invalid");
  }

  return scheduleModel.findAvailability({
    status: normalizedStatus,
  });
}

async function getOwnAvailability(employeeIdentifier) {
  return scheduleModel.findAvailabilityByEmployee(employeeIdentifier);
}

async function updateAvailability({ employeeIdentifier, status, now = new Date() }) {
  const normalizedEmployeeIdentifier = normalizeEmployeeIdentifier(employeeIdentifier);
  const normalizedStatus = String(status || "").trim().toUpperCase();

  if (!AVAILABILITY_STATUSES.includes(normalizedStatus)) {
    throw createHttpError(400, "status must be AVAILABLE, BREAK, or OFFLINE");
  }

  if (normalizedStatus === "AVAILABLE") {
    const bangkokNow = getBangkokDateAndMinute(now);
    const schedule = await findEffectiveScheduleByEmployeeAndDate({
      employeeIdentifier: normalizedEmployeeIdentifier,
      scheduleDate: parseIsoDate(bangkokNow.date, "scheduleDate"),
    });

    assertCanSetAvailable(schedule, now);
  }

  return scheduleModel.upsertAvailability({
    employeeIdentifier: normalizedEmployeeIdentifier,
    status: normalizedStatus,
  });
}

async function updateOwnAvailability({ employeeIdentifier, status, now = new Date() }) {
  return updateAvailability({
    employeeIdentifier,
    status,
    now,
  });
}

async function assertCanAcceptWork({ employeeIdentifier, now = new Date() }) {
  const bangkokNow = getBangkokDateAndMinute(now);
  const schedule = await findEffectiveScheduleByEmployeeAndDate({
    employeeIdentifier,
    scheduleDate: parseIsoDate(bangkokNow.date, "scheduleDate"),
  });
  const availability = await scheduleModel.findAvailabilityByEmployee(employeeIdentifier);

  assertCanSetAvailable(schedule, now);

  if (availability.status !== "AVAILABLE") {
    throw createHttpError(409, "Agent must be available to accept waiting work");
  }
}

function buildCoverageDay(date, schedules) {
  const dayOfWeek = date.getUTCDay();
  const dateKey = formatDate(date);
  const normalShiftCount = schedules.filter(
    (schedule) =>
      schedule.shiftTemplate?.code === "NORMAL" ||
      (dayOfWeek >= 1 && dayOfWeek <= 5 && schedule.shiftTemplate?.code === "OT")
  ).length;
  const otCoverageCount = schedules.filter(
    (schedule) => schedule.shiftTemplate?.code === "OT"
  ).length;
  const weekendShiftCount = schedules.filter(
    (schedule) => schedule.shiftTemplate?.code === "WEEKEND"
  ).length;
  const offCount = schedules.filter(
    (schedule) => schedule.shiftTemplate?.code === "OFF"
  ).length;
  const leaveCount = schedules.filter((schedule) =>
    LEAVE_SHIFT_CODES.includes(schedule.shiftTemplate?.code)
  ).length;
  const scheduledStaffCount = schedules.filter((schedule) =>
    WORKING_SHIFT_CODES.includes(schedule.shiftTemplate?.code)
  ).length;
  const eveningStartMinute = parseTimeToMinutes(EVENING_START);
  const eveningEndMinute = parseTimeToMinutes(EVENING_END);
  const hasEveningCoverage = schedules.some((schedule) => {
    const shiftTemplate = schedule.shiftTemplate;
    const startMinute = parseTimeToMinutes(schedule.startTime || shiftTemplate?.startTime);
    const endMinute = parseTimeToMinutes(schedule.endTime || shiftTemplate?.endTime);

    return (
      shiftTemplate?.canReceiveWork &&
      startMinute !== null &&
      endMinute !== null &&
      startMinute <= eveningStartMinute &&
      endMinute >= eveningEndMinute
    );
  });
  const missingCoverage = [];

  if (dayOfWeek >= 1 && dayOfWeek <= 5 && normalShiftCount < COVERAGE_REQUIREMENTS.minWeekdayNormal) {
    missingCoverage.push("Missing normal coverage");
  }

  if (COVERAGE_REQUIREMENTS.requiredOtDays.includes(dayOfWeek) && otCoverageCount < 1) {
    missingCoverage.push("Missing OT coverage");
  }

  if (
    COVERAGE_REQUIREMENTS.requiredWeekendDays.includes(dayOfWeek) &&
    weekendShiftCount < COVERAGE_REQUIREMENTS.minWeekendStaff
  ) {
    missingCoverage.push("Missing weekend coverage");
  }

  return {
    date: dateKey,
    scheduledStaffCount,
    normalShiftCount,
    otCoverageCount,
    weekendShiftCount,
    offCount,
    leaveCount,
    leaveSickCount: leaveCount,
    hasEveningCoverage,
    isCovered: missingCoverage.length === 0,
    coverageStatus: missingCoverage.length === 0 ? "Covered" : "Needs Coverage",
    missingCoverage,
    warning: missingCoverage[0] || null,
  };
}

async function getCoverageSummary({ weekStart }) {
  const { startDate, endDate } = getWeekRange(weekStart);
  const schedules = await addImplicitWeekdayNormalSchedules({
    schedules: await scheduleModel.findSchedulesInRange({
      startDate,
      endDate,
    }),
    startDate,
    endDate,
  });

  return Array.from({ length: 7 }, (_unused, index) => {
    const date = addDays(startDate, index);
    const dateKey = formatDate(date);
    const daySchedules = schedules.filter((schedule) => schedule.scheduleDate === dateKey);

    return buildCoverageDay(date, daySchedules);
  });
}

async function getScheduleWeek({ weekStart }) {
  const { startDate } = getWeekRange(weekStart);

  return scheduleModel.findScheduleWeek(startDate);
}

async function approveScheduleWeek({ weekStart, employeeIdentifiers, approvedBy }) {
  const { startDate } = getWeekRange(weekStart);
  const scheduleWeek = await scheduleModel.findRawScheduleWeek(startDate);

  if (scheduleWeek?.status === LOCKED_STATUS) {
    throw createHttpError(409, "This schedule week is locked");
  }

  await materializeWeekSchedules({
    weekStart,
    employeeIdentifiers,
    createdBy: approvedBy,
  });

  return scheduleModel.approveWeek({
    weekStartDate: startDate,
    approvedBy,
  });
}

module.exports = {
  AVAILABILITY_STATUSES,
  COVERAGE_REQUIREMENTS,
  assertCanAcceptWork,
  assertCanSetAvailable,
  buildCoverageDay,
  copyPreviousWeekSchedules,
  createSchedule,
  getActiveShiftTemplates,
  getAvailability,
  getBangkokDateAndMinute,
  getCoverageSummary,
  getOwnAvailability,
  getSchedules,
  getScheduleWeek,
  getWeekRange,
  materializeWeekSchedules,
  parseIsoDate,
  approveScheduleWeek,
  updateAvailability,
  updateOwnAvailability,
  updateSchedule,
};
