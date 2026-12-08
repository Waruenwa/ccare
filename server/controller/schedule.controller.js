const scheduleService = require("../services/schedule.service");

function getEmployeeIdentifier(user) {
  return String(user?.id || "").trim();
}

async function getShiftTemplates(_req, res, next) {
  try {
    return res.status(200).json({
      shiftTemplates: await scheduleService.getActiveShiftTemplates(),
    });
  } catch (error) {
    return next(error);
  }
}

async function getSchedules(req, res, next) {
  try {
    return res.status(200).json({
      schedules: await scheduleService.getSchedules({
        weekStart: req.query.weekStart,
        employeeIdentifier:
          typeof req.query.employeeIdentifier === "string"
            ? req.query.employeeIdentifier.trim()
            : "",
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function createSchedule(req, res, next) {
  try {
    const schedule = await scheduleService.createSchedule({
      employeeIdentifier: req.body?.employeeIdentifier,
      shiftTemplateId: req.body?.shiftTemplateId,
      scheduleDate: req.body?.scheduleDate,
      startTime: req.body?.startTime,
      endTime: req.body?.endTime,
      note: req.body?.note,
      replacementForScheduleId: req.body?.replacementForScheduleId,
      createdBy: getEmployeeIdentifier(req.user),
    });

    return res.status(201).json({
      schedule,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateSchedule(req, res, next) {
  try {
    const schedule = await scheduleService.updateSchedule({
      id: req.params.id,
      employeeIdentifier: req.body?.employeeIdentifier,
      shiftTemplateId: req.body?.shiftTemplateId,
      scheduleDate: req.body?.scheduleDate,
      startTime: req.body?.startTime,
      endTime: req.body?.endTime,
      note: req.body?.note,
      replacementForScheduleId: req.body?.replacementForScheduleId,
      updatedBy: getEmployeeIdentifier(req.user),
    });

    return res.status(200).json({
      schedule,
    });
  } catch (error) {
    return next(error);
  }
}

async function copyPreviousWeekSchedules(req, res, next) {
  try {
    const result = await scheduleService.copyPreviousWeekSchedules({
      targetWeekStart: req.body?.targetWeekStart,
      createdBy: getEmployeeIdentifier(req.user),
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function getOwnSchedule(req, res, next) {
  try {
    return res.status(200).json({
      schedules: await scheduleService.getSchedules({
        weekStart: req.query.weekStart,
        employeeIdentifier: getEmployeeIdentifier(req.user),
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function getAvailability(req, res, next) {
  try {
    return res.status(200).json({
      availability: await scheduleService.getAvailability({
        status: req.query.status,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function getOwnAvailability(req, res, next) {
  try {
    return res.status(200).json({
      availability: await scheduleService.getOwnAvailability(
        getEmployeeIdentifier(req.user)
      ),
    });
  } catch (error) {
    return next(error);
  }
}

async function updateOwnAvailability(req, res, next) {
  try {
    return res.status(200).json({
      availability: await scheduleService.updateOwnAvailability({
        employeeIdentifier: getEmployeeIdentifier(req.user),
        status: req.body?.status,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function getCoverage(req, res, next) {
  try {
    return res.status(200).json({
      coverage: await scheduleService.getCoverageSummary({
        weekStart: req.query.weekStart,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function getScheduleWeek(req, res, next) {
  try {
    return res.status(200).json({
      scheduleWeek: await scheduleService.getScheduleWeek({
        weekStart: req.query.weekStart,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function approveScheduleWeek(req, res, next) {
  try {
    return res.status(200).json({
      scheduleWeek: await scheduleService.approveScheduleWeek({
        weekStart: req.body?.weekStart,
        employeeIdentifiers: req.body?.employeeIdentifiers,
        approvedBy: getEmployeeIdentifier(req.user),
      }),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  approveScheduleWeek,
  copyPreviousWeekSchedules,
  createSchedule,
  getAvailability,
  getCoverage,
  getOwnAvailability,
  getOwnSchedule,
  getSchedules,
  getScheduleWeek,
  getShiftTemplates,
  updateOwnAvailability,
  updateSchedule,
};
