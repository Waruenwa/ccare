const express = require("express");
const scheduleController = require("../controller/schedule.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const {
  requireCallCenterAgent,
  requireCallCenterRole,
  requireScheduleManager,
} = require("../middleware/callcenter-role.middleware");

const router = express.Router();

router.use(express.json());

router.get(
  "/shift-templates",
  requireAuth,
  requireCallCenterRole,
  scheduleController.getShiftTemplates
);

router.get(
  "/schedules",
  requireAuth,
  requireScheduleManager,
  scheduleController.getSchedules
);
router.get(
  "/schedule-week",
  requireAuth,
  requireScheduleManager,
  scheduleController.getScheduleWeek
);
router.post(
  "/schedules",
  requireAuth,
  requireScheduleManager,
  scheduleController.createSchedule
);
router.post(
  "/schedules/copy-previous-week",
  requireAuth,
  requireScheduleManager,
  scheduleController.copyPreviousWeekSchedules
);
router.post(
  "/schedule-week/approve",
  requireAuth,
  requireScheduleManager,
  scheduleController.approveScheduleWeek
);
router.get(
  "/schedules/me",
  requireAuth,
  requireCallCenterAgent,
  scheduleController.getOwnSchedule
);
router.patch(
  "/schedules/:id",
  requireAuth,
  requireScheduleManager,
  scheduleController.updateSchedule
);

router.get(
  "/availability",
  requireAuth,
  requireScheduleManager,
  scheduleController.getAvailability
);
router.get(
  "/availability/me",
  requireAuth,
  requireCallCenterAgent,
  scheduleController.getOwnAvailability
);
router.patch(
  "/availability/me",
  requireAuth,
  requireCallCenterAgent,
  scheduleController.updateOwnAvailability
);

router.get(
  "/supervisor/coverage",
  requireAuth,
  requireScheduleManager,
  scheduleController.getCoverage
);

module.exports = router;
