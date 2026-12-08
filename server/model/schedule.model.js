const { getPrisma } = require("../config/db");

const DEFAULT_SHIFT_TEMPLATES = [
  {
    code: "NORMAL",
    name: "Normal Shift",
    startTime: "08:30",
    endTime: "17:30",
    color: "blue",
    canReceiveWork: true,
  },
  {
    code: "OT",
    name: "OT Shift",
    startTime: "17:30",
    endTime: "20:00",
    color: "purple",
    canReceiveWork: true,
  },
  {
    code: "WEEKEND",
    name: "Weekend Shift",
    startTime: "08:30",
    endTime: "17:30",
    color: "teal",
    canReceiveWork: true,
  },
  {
    code: "LEAVE",
    name: "Personal Leave",
    startTime: null,
    endTime: null,
    color: "yellow",
    canReceiveWork: false,
  },
  {
    code: "SICK",
    name: "Sick Leave",
    startTime: null,
    endTime: null,
    color: "orange",
    canReceiveWork: false,
  },
  {
    code: "OFF",
    name: "Day Off",
    startTime: null,
    endTime: null,
    color: "gray",
    canReceiveWork: false,
  },
];

const SCHEDULE_INCLUDE = {
  shiftTemplate: true,
  replacementForSchedule: {
    include: {
      shiftTemplate: true,
    },
  },
  replacementSchedules: {
    include: {
      shiftTemplate: true,
    },
    orderBy: {
      employeeIdentifier: "asc",
    },
  },
};

function serializeShiftTemplate(shiftTemplate) {
  const startTime = shiftTemplate.code === "OT" ? "17:30" : shiftTemplate.startTime;
  const endTime = shiftTemplate.code === "OT" ? "20:00" : shiftTemplate.endTime;

  return {
    id: shiftTemplate.id.toString(),
    code: shiftTemplate.code,
    name: shiftTemplate.name,
    startTime,
    endTime,
    color: shiftTemplate.color,
    canReceiveWork: shiftTemplate.canReceiveWork,
    isActive: shiftTemplate.isActive,
  };
}

function serializeSchedule(schedule) {
  const serializedShiftTemplate = schedule.shiftTemplate
    ? serializeShiftTemplate(schedule.shiftTemplate)
    : null;

  return {
    id: schedule.id.toString(),
    employeeIdentifier: schedule.employeeIdentifier,
    shiftTemplateId: schedule.shiftTemplateId.toString(),
    scheduleDate: schedule.scheduleDate.toISOString().slice(0, 10),
    startTime: schedule.startTime || serializedShiftTemplate?.startTime || null,
    endTime: schedule.endTime || serializedShiftTemplate?.endTime || null,
    note: schedule.note || "",
    replacementForScheduleId: schedule.replacementForScheduleId?.toString() || null,
    replacementFor: schedule.replacementForSchedule
      ? {
          id: schedule.replacementForSchedule.id.toString(),
          employeeIdentifier: schedule.replacementForSchedule.employeeIdentifier,
          shiftTemplate: schedule.replacementForSchedule.shiftTemplate
            ? serializeShiftTemplate(schedule.replacementForSchedule.shiftTemplate)
            : null,
        }
      : null,
    replacements: (schedule.replacementSchedules || []).map((replacement) => ({
      id: replacement.id.toString(),
      employeeIdentifier: replacement.employeeIdentifier,
      shiftTemplate: replacement.shiftTemplate
        ? serializeShiftTemplate(replacement.shiftTemplate)
        : null,
    })),
    createdBy: schedule.createdBy,
    updatedBy: schedule.updatedBy,
    createdAt: schedule.createdAt,
    updatedAt: schedule.updatedAt,
    shiftTemplate: serializedShiftTemplate,
  };
}

function serializeAvailability(availability) {
  return {
    id: availability.id.toString(),
    employeeIdentifier: availability.employeeIdentifier,
    status: availability.status,
    updatedAt: availability.updatedAt,
  };
}

function serializeScheduleWeek(scheduleWeek, weekStartDate) {
  if (!scheduleWeek) {
    return {
      weekStartDate: weekStartDate.toISOString().slice(0, 10),
      status: "DRAFT",
      approvedBy: null,
      approvedAt: null,
      lockedBy: null,
      lockedAt: null,
    };
  }

  return {
    id: scheduleWeek.id.toString(),
    weekStartDate: scheduleWeek.weekStartDate.toISOString().slice(0, 10),
    status: scheduleWeek.status,
    approvedBy: scheduleWeek.approvedBy,
    approvedAt: scheduleWeek.approvedAt,
    lockedBy: scheduleWeek.lockedBy,
    lockedAt: scheduleWeek.lockedAt,
    createdAt: scheduleWeek.createdAt,
    updatedAt: scheduleWeek.updatedAt,
  };
}

async function seedDefaultShiftTemplates() {
  const prisma = getPrisma();

  await Promise.all(
    DEFAULT_SHIFT_TEMPLATES.map((template) =>
      prisma.shiftTemplate.upsert({
        where: {
          code: template.code,
        },
        update: {
          name: template.name,
          startTime: template.startTime,
          endTime: template.endTime,
          color: template.color,
          canReceiveWork: template.canReceiveWork,
          isActive: true,
        },
        create: {
          ...template,
          isActive: true,
        },
      })
    )
  );

  await prisma.shiftTemplate.updateMany({
    where: {
      code: {
        in: ["SICK_LEAVE", "PERSONAL_LEAVE", "VACATION"],
      },
    },
    data: {
      isActive: false,
    },
  });
}

async function findActiveShiftTemplates() {
  const prisma = getPrisma();
  const shiftTemplates = await prisma.shiftTemplate.findMany({
    where: {
      isActive: true,
    },
    orderBy: {
      id: "asc",
    },
  });

  return shiftTemplates.map(serializeShiftTemplate);
}

async function findActiveShiftTemplateById(shiftTemplateId) {
  const prisma = getPrisma();

  return prisma.shiftTemplate.findFirst({
    where: {
      id: shiftTemplateId,
      isActive: true,
    },
  });
}

async function findActiveShiftTemplateByCode(code) {
  const prisma = getPrisma();

  return prisma.shiftTemplate.findFirst({
    where: {
      code,
      isActive: true,
    },
  });
}

async function findKnownEmployeeIdentifiers({ startDate, endDate } = {}) {
  const prisma = getPrisma();
  const [scheduleEmployees, availabilityEmployees] = await Promise.all([
    prisma.employeeSchedule.findMany({
      where:
        startDate && endDate
          ? {
              scheduleDate: {
                gte: startDate,
                lte: endDate,
              },
            }
          : {},
      distinct: ["employeeIdentifier"],
      select: {
        employeeIdentifier: true,
      },
    }),
    prisma.employeeAvailability.findMany({
      distinct: ["employeeIdentifier"],
      select: {
        employeeIdentifier: true,
      },
    }),
  ]);
  const employeeSet = new Set();

  scheduleEmployees.forEach((row) => employeeSet.add(row.employeeIdentifier));
  availabilityEmployees.forEach((row) => employeeSet.add(row.employeeIdentifier));

  return Array.from(employeeSet).sort((left, right) => left.localeCompare(right));
}

async function findSchedulesInRange({ startDate, endDate, employeeIdentifier }) {
  const prisma = getPrisma();
  const schedules = await prisma.employeeSchedule.findMany({
    where: {
      scheduleDate: {
        gte: startDate,
        lte: endDate,
      },
      ...(employeeIdentifier ? { employeeIdentifier } : {}),
    },
    include: SCHEDULE_INCLUDE,
    orderBy: [{ scheduleDate: "asc" }, { employeeIdentifier: "asc" }],
  });

  return schedules.map(serializeSchedule);
}

async function findScheduleByEmployeeAndDate({ employeeIdentifier, scheduleDate }) {
  const prisma = getPrisma();

  return prisma.employeeSchedule.findUnique({
    where: {
      employeeIdentifier_scheduleDate: {
        employeeIdentifier,
        scheduleDate,
      },
    },
    include: SCHEDULE_INCLUDE,
  });
}

async function findScheduleById(id) {
  const prisma = getPrisma();

  return prisma.employeeSchedule.findUnique({
    where: {
      id,
    },
    include: SCHEDULE_INCLUDE,
  });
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
  const prisma = getPrisma();
  const schedule = await prisma.employeeSchedule.create({
    data: {
      employeeIdentifier,
      shiftTemplateId,
      scheduleDate,
      startTime,
      endTime,
      note,
      replacementForScheduleId,
      createdBy,
    },
    include: SCHEDULE_INCLUDE,
  });

  return serializeSchedule(schedule);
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
  const prisma = getPrisma();
  const schedule = await prisma.employeeSchedule.update({
    where: {
      id,
    },
    data: {
      ...(employeeIdentifier ? { employeeIdentifier } : {}),
      ...(shiftTemplateId ? { shiftTemplateId } : {}),
      ...(scheduleDate ? { scheduleDate } : {}),
      ...(startTime !== undefined ? { startTime } : {}),
      ...(endTime !== undefined ? { endTime } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(replacementForScheduleId !== undefined ? { replacementForScheduleId } : {}),
      updatedBy,
    },
    include: SCHEDULE_INCLUDE,
  });

  return serializeSchedule(schedule);
}

async function copyPreviousWeekSchedules({ previousWeekStart, previousWeekEnd, targetWeekStart, createdBy }) {
  const prisma = getPrisma();
  const previousSchedules = await prisma.employeeSchedule.findMany({
    where: {
      scheduleDate: {
        gte: previousWeekStart,
        lte: previousWeekEnd,
      },
    },
    orderBy: [{ scheduleDate: "asc" }, { employeeIdentifier: "asc" }],
  });
  let copiedCount = 0;
  let skippedCount = 0;

  for (const schedule of previousSchedules) {
    const offsetDays = Math.round(
      (schedule.scheduleDate.getTime() - previousWeekStart.getTime()) / 86400000
    );
    const targetDate = new Date(targetWeekStart.getTime() + offsetDays * 86400000);
    const existingSchedule = await prisma.employeeSchedule.findUnique({
      where: {
        employeeIdentifier_scheduleDate: {
          employeeIdentifier: schedule.employeeIdentifier,
          scheduleDate: targetDate,
        },
      },
      select: {
        id: true,
      },
    });

    if (existingSchedule) {
      skippedCount += 1;
      continue;
    }

    await prisma.employeeSchedule.create({
      data: {
        employeeIdentifier: schedule.employeeIdentifier,
        shiftTemplateId: schedule.shiftTemplateId,
        scheduleDate: targetDate,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        note: schedule.note,
        createdBy,
      },
    });
    copiedCount += 1;
  }

  return {
    copiedCount,
    skippedCount,
  };
}

async function createMissingWeekSchedules({
  startDate,
  endDate,
  employeeIdentifiers,
  weekdayShiftTemplateId,
  weekendShiftTemplateId,
  createdBy,
}) {
  const prisma = getPrisma();
  let createdCount = 0;
  let skippedCount = 0;

  for (const employeeIdentifier of employeeIdentifiers) {
    for (
      let date = new Date(startDate.getTime());
      date <= endDate;
      date = new Date(date.getTime() + 86400000)
    ) {
      const dayOfWeek = date.getUTCDay();
      const shiftTemplateId =
        dayOfWeek === 0 || dayOfWeek === 6
          ? weekendShiftTemplateId
          : weekdayShiftTemplateId;
      const existingSchedule = await prisma.employeeSchedule.findUnique({
        where: {
          employeeIdentifier_scheduleDate: {
            employeeIdentifier,
            scheduleDate: date,
          },
        },
        select: {
          id: true,
        },
      });

      if (existingSchedule) {
        skippedCount += 1;
        continue;
      }

      await prisma.employeeSchedule.create({
        data: {
          employeeIdentifier,
          shiftTemplateId,
          scheduleDate: date,
          startTime: null,
          endTime: null,
          note: null,
          createdBy,
        },
      });
      createdCount += 1;
    }
  }

  return {
    createdCount,
    skippedCount,
  };
}

async function findScheduleWeek(weekStartDate) {
  const prisma = getPrisma();
  const scheduleWeek = await prisma.scheduleWeek.findUnique({
    where: {
      weekStartDate,
    },
  });

  return serializeScheduleWeek(scheduleWeek, weekStartDate);
}

async function findRawScheduleWeek(weekStartDate) {
  const prisma = getPrisma();

  return prisma.scheduleWeek.findUnique({
    where: {
      weekStartDate,
    },
  });
}

async function markWeekDraft(weekStartDate) {
  const prisma = getPrisma();
  const scheduleWeek = await prisma.scheduleWeek.upsert({
    where: {
      weekStartDate,
    },
    update: {
      status: "DRAFT",
      approvedBy: null,
      approvedAt: null,
    },
    create: {
      weekStartDate,
      status: "DRAFT",
    },
  });

  return serializeScheduleWeek(scheduleWeek, weekStartDate);
}

async function approveWeek({ weekStartDate, approvedBy }) {
  const prisma = getPrisma();
  const scheduleWeek = await prisma.scheduleWeek.upsert({
    where: {
      weekStartDate,
    },
    update: {
      status: "APPROVED",
      approvedBy,
      approvedAt: new Date(),
    },
    create: {
      weekStartDate,
      status: "APPROVED",
      approvedBy,
      approvedAt: new Date(),
    },
  });

  return serializeScheduleWeek(scheduleWeek, weekStartDate);
}

async function findAvailability({ status }) {
  const prisma = getPrisma();
  const rows = await prisma.employeeAvailability.findMany({
    where: status ? { status } : {},
    orderBy: {
      employeeIdentifier: "asc",
    },
  });

  return rows.map(serializeAvailability);
}

async function findAvailabilityByEmployee(employeeIdentifier) {
  const prisma = getPrisma();

  const availability = await prisma.employeeAvailability.findUnique({
    where: {
      employeeIdentifier,
    },
  });

  if (!availability) {
    return {
      employeeIdentifier,
      status: "OFFLINE",
      updatedAt: null,
    };
  }

  return serializeAvailability(availability);
}

async function upsertAvailability({ employeeIdentifier, status }) {
  const prisma = getPrisma();
  const availability = await prisma.employeeAvailability.upsert({
    where: {
      employeeIdentifier,
    },
    update: {
      status,
    },
    create: {
      employeeIdentifier,
      status,
    },
  });

  return serializeAvailability(availability);
}

module.exports = {
  DEFAULT_SHIFT_TEMPLATES,
  approveWeek,
  copyPreviousWeekSchedules,
  createMissingWeekSchedules,
  createSchedule,
  findActiveShiftTemplateById,
  findActiveShiftTemplateByCode,
  findActiveShiftTemplates,
  findAvailability,
  findAvailabilityByEmployee,
  findKnownEmployeeIdentifiers,
  findRawScheduleWeek,
  findScheduleByEmployeeAndDate,
  findScheduleById,
  findScheduleWeek,
  findSchedulesInRange,
  markWeekDraft,
  seedDefaultShiftTemplates,
  updateSchedule,
  upsertAvailability,
};
