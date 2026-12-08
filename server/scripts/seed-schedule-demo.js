const { getPrisma, disconnectDatabase } = require("../config/db");
const scheduleModel = require("../model/schedule.model");

const DEMO_EMPLOYEES = [
  { employeeIdentifier: "waruen.w", availability: "AVAILABLE" },
  { employeeIdentifier: "sutida.s", availability: "BREAK" },
  { employeeIdentifier: "narin.c", availability: "AVAILABLE" },
  { employeeIdentifier: "kanya.p", availability: "OFFLINE" },
  { employeeIdentifier: "thanaporn.k", availability: "OFFLINE" },
];

const CURRENT_WEEK_PATTERN = {
  "waruen.w": ["NORMAL", "NORMAL", "OT", "NORMAL", "NORMAL", "OFF", "OFF"],
  "sutida.s": ["OT", "NORMAL", "NORMAL", "NORMAL", "VACATION", "OFF", "OFF"],
  "narin.c": ["NORMAL", "OT", "NORMAL", "SICK_LEAVE", "NORMAL", "OFF", "OFF"],
  "kanya.p": ["PERSONAL_LEAVE", "NORMAL", "NORMAL", "OT", "NORMAL", "OFF", "OFF"],
  "thanaporn.k": ["NORMAL", "NORMAL", "NORMAL", "NORMAL", "OT", "OFF", "OFF"],
};

const PREVIOUS_WEEK_PATTERN = {
  "waruen.w": ["NORMAL", "NORMAL", "NORMAL", "OT", "NORMAL", "OFF", "OFF"],
  "sutida.s": ["NORMAL", "OT", "NORMAL", "NORMAL", "NORMAL", "OFF", "OFF"],
  "narin.c": ["OT", "NORMAL", "NORMAL", "NORMAL", "VACATION", "OFF", "OFF"],
  "kanya.p": ["NORMAL", "NORMAL", "SICK_LEAVE", "NORMAL", "OT", "OFF", "OFF"],
  "thanaporn.k": ["NORMAL", "NORMAL", "OT", "PERSONAL_LEAVE", "NORMAL", "OFF", "OFF"],
};

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function getBangkokToday() {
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

  return new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00.000Z`);
}

function getMonday(date) {
  const day = date.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;

  return addDays(date, offset);
}

async function getShiftTemplateLookup(prisma) {
  const shiftTemplates = await prisma.shiftTemplate.findMany({
    where: {
      isActive: true,
    },
  });

  return new Map(shiftTemplates.map((shiftTemplate) => [shiftTemplate.code, shiftTemplate]));
}

async function seedWeek({ prisma, weekStart, pattern, shiftTemplateLookup, createdBy }) {
  for (const employee of DEMO_EMPLOYEES) {
    const shiftCodes = pattern[employee.employeeIdentifier];

    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const shiftTemplate = shiftTemplateLookup.get(shiftCodes[dayIndex]);

      if (!shiftTemplate) {
        throw new Error(`Missing shift template ${shiftCodes[dayIndex]}`);
      }

      await prisma.employeeSchedule.upsert({
        where: {
          employeeIdentifier_scheduleDate: {
            employeeIdentifier: employee.employeeIdentifier,
            scheduleDate: addDays(weekStart, dayIndex),
          },
        },
        update: {
          shiftTemplateId: shiftTemplate.id,
          updatedBy: createdBy,
        },
        create: {
          employeeIdentifier: employee.employeeIdentifier,
          scheduleDate: addDays(weekStart, dayIndex),
          shiftTemplateId: shiftTemplate.id,
          createdBy,
        },
      });
    }
  }
}

async function seedAvailability(prisma) {
  await Promise.all(
    DEMO_EMPLOYEES.map((employee) =>
      prisma.employeeAvailability.upsert({
        where: {
          employeeIdentifier: employee.employeeIdentifier,
        },
        update: {
          status: employee.availability,
        },
        create: {
          employeeIdentifier: employee.employeeIdentifier,
          status: employee.availability,
        },
      })
    )
  );
}

async function main() {
  const prisma = getPrisma();
  const currentWeekStart = getMonday(getBangkokToday());
  const previousWeekStart = addDays(currentWeekStart, -7);

  await scheduleModel.seedDefaultShiftTemplates();

  const shiftTemplateLookup = await getShiftTemplateLookup(prisma);

  await seedWeek({
    prisma,
    weekStart: previousWeekStart,
    pattern: PREVIOUS_WEEK_PATTERN,
    shiftTemplateLookup,
    createdBy: "demo.seed",
  });
  await seedWeek({
    prisma,
    weekStart: currentWeekStart,
    pattern: CURRENT_WEEK_PATTERN,
    shiftTemplateLookup,
    createdBy: "demo.seed",
  });
  await seedAvailability(prisma);

  console.log("Demo staff schedules are ready", {
    currentWeekStart: currentWeekStart.toISOString().slice(0, 10),
    employees: DEMO_EMPLOYEES.length,
  });
}

main()
  .catch((error) => {
    console.error("Failed to seed demo staff schedules", {
      message: error.message,
    });
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
