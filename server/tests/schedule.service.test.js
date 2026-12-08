const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assertCanSetAvailable,
  buildCoverageDay,
  getWeekRange,
} = require("../services/schedule.service");

const normalSchedule = {
  scheduleDate: new Date("2026-08-03T00:00:00.000Z"),
  shiftTemplate: {
    code: "NORMAL",
    startTime: "08:30",
    endTime: "17:30",
    canReceiveWork: true,
  },
};

const weekdayOtSchedule = {
  scheduleDate: new Date("2026-08-03T00:00:00.000Z"),
  shiftTemplate: {
    code: "OT",
    startTime: "17:30",
    endTime: "20:00",
    canReceiveWork: true,
  },
};

test("getWeekRange requires Monday weekStart", () => {
  const range = getWeekRange("2026-08-03");

  assert.equal(range.startDate.toISOString(), "2026-08-03T00:00:00.000Z");
  assert.equal(range.endDate.toISOString(), "2026-08-09T00:00:00.000Z");
  assert.throws(() => getWeekRange("2026-08-04"), /weekStart must be a Monday/);
});

test("assertCanSetAvailable accepts current Bangkok time inside assigned shift", () => {
  assert.doesNotThrow(() =>
    assertCanSetAvailable(normalSchedule, new Date("2026-08-03T02:00:00.000Z"))
  );
});

test("assertCanSetAvailable rejects outside shift hours", () => {
  assert.throws(
    () => assertCanSetAvailable(normalSchedule, new Date("2026-08-03T13:31:00.000Z")),
    (error) => error.statusCode === 409 && /outside assigned shift hours/.test(error.message)
  );
});

test("assertCanSetAvailable treats weekday OT staff as normal plus evening OT", () => {
  assert.doesNotThrow(() =>
    assertCanSetAvailable(weekdayOtSchedule, new Date("2026-08-03T03:00:00.000Z"))
  );

  assert.doesNotThrow(() =>
    assertCanSetAvailable(weekdayOtSchedule, new Date("2026-08-03T12:30:00.000Z"))
  );
});

test("assertCanSetAvailable rejects off or leave shifts", () => {
  assert.throws(
    () =>
      assertCanSetAvailable(
        {
          shiftTemplate: {
            code: "OFF",
            startTime: null,
            endTime: null,
            canReceiveWork: false,
          },
        },
        new Date("2026-08-03T02:00:00.000Z")
      ),
    (error) => error.statusCode === 409 && /cannot receive work/.test(error.message)
  );
});

test("buildCoverageDay reports missing OT coverage from configurable weekday rule", () => {
  const coverage = buildCoverageDay(new Date("2026-08-03T00:00:00.000Z"), [
    {
      shiftTemplate: {
        code: "NORMAL",
        startTime: "08:30",
        endTime: "17:30",
        canReceiveWork: true,
      },
    },
  ]);

  assert.equal(coverage.normalShiftCount, 1);
  assert.equal(coverage.otCoverageCount, 0);
  assert.equal(coverage.hasEveningCoverage, false);
  assert.equal(coverage.coverageStatus, "Needs Coverage");
  assert.deepEqual(coverage.missingCoverage, ["Missing OT coverage"]);
  assert.equal(coverage.warning, "Missing OT coverage");
});

test("buildCoverageDay reports covered when weekday normal and OT are assigned", () => {
  const coverage = buildCoverageDay(new Date("2026-08-03T00:00:00.000Z"), [
    {
      shiftTemplate: {
        code: "NORMAL",
        startTime: "08:30",
        endTime: "17:30",
        canReceiveWork: true,
      },
    },
    {
      shiftTemplate: {
        code: "OT",
        startTime: "17:30",
        endTime: "20:00",
        canReceiveWork: true,
      },
    },
  ]);

  assert.equal(coverage.otCoverageCount, 1);
  assert.equal(coverage.hasEveningCoverage, true);
  assert.equal(coverage.coverageStatus, "Covered");
  assert.deepEqual(coverage.missingCoverage, []);
  assert.equal(coverage.warning, null);
});

test("buildCoverageDay requires weekend coverage on Saturday and Sunday", () => {
  const coverage = buildCoverageDay(new Date("2026-08-08T00:00:00.000Z"), []);

  assert.equal(coverage.coverageStatus, "Needs Coverage");
  assert.deepEqual(coverage.missingCoverage, ["Missing weekend coverage"]);
});
