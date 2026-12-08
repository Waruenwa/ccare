const express = require("express");
const internalLineController = require("../controller/internal-line.controller");

const router = express.Router();

router.use(express.json());

router.post("/verify-customer", internalLineController.verifyCustomer);
router.post("/cases", internalLineController.createCase);
router.post("/cases/status", internalLineController.getCaseStatus);
router.post("/cases/rating", internalLineController.recordSatisfactionRating);
router.post("/messages/inbound", internalLineController.saveInboundMessage);

module.exports = router;
