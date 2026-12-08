const express = require("express");
const lineController = require("../controller/line.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const {
  requireCallCenterAgent,
  requireCallCenterHead,
  requireCallCenterRole,
  requireCustomerSearchRole,
} = require("../middleware/callcenter-role.middleware");

const router = express.Router();

router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  require('../services/line-webhook-proxy').proxyLineWebhook,
  lineController.handleWebhook
);

router.use(express.json());

router.get("/webhook-config", lineController.getWebhookConfig);
router.get("/customer/login/start", lineController.startLineCustomerLogin);
router.get(
  "/customer/login/callback",
  lineController.handleLineCustomerLoginCallback
);
router.get(
  "/customer/login/session/:sessionId",
  lineController.getLineCustomerLoginSession
);
router.post("/customer/register", lineController.registerCustomer);
router.get(
  "/customers",
  requireAuth,
  requireCallCenterHead,
  lineController.getLineCustomersForHead
);
router.get(
  "/customer-search",
  requireAuth,
  requireCustomerSearchRole,
  lineController.searchCustomers
);
router.get("/dashboard", requireAuth, requireCallCenterAgent, lineController.getDashboard);
router.get("/conversations", requireAuth, requireCallCenterRole, lineController.getConversations);
router.get(
  "/conversations/:lineUserId/messages",
  requireAuth,
  requireCallCenterRole,
  lineController.getConversationMessages
);
router.post(
  "/conversations/:lineUserId/assign",
  requireAuth,
  requireCallCenterAgent,
  lineController.assignConversation
);
router.patch(
  "/conversations/:lineUserId/status",
  requireAuth,
  requireCallCenterAgent,
  lineController.updateConversationStatus
);
router.patch(
  "/conversations/:lineUserId/mode",
  requireAuth,
  requireCallCenterAgent,
  lineController.updateConversationMode
);
router.post(
  "/conversations/:lineUserId/transfer-to-collector",
  requireAuth,
  requireCallCenterAgent,
  lineController.transferConversationToCollector
);
router.post(
  "/conversations/:lineUserId/messages",
  requireAuth,
  requireCallCenterAgent,
  lineController.sendConversationMessage
);

module.exports = router;
