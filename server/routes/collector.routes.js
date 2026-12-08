const express = require("express");
const collectorController = require("../controller/collector.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const { requireCollectorRole } = require("../middleware/callcenter-role.middleware");

const router = express.Router();

router.use(express.json());
router.use(requireAuth, requireCollectorRole);

router.get("/cases", collectorController.getCollectorCases);
router.patch("/cases/:conversationId", collectorController.updateCollectorCase);

module.exports = router;
