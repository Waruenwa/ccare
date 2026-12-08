const conversationModel = require("../model/conversation.model");

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function getCollectorCases(req, res, next) {
  try {
    const status = typeof req.query.status === "string"
      ? req.query.status.toUpperCase()
      : undefined;

    if (status && !["PENDING", "DONE"].includes(status)) {
      throw createHttpError(400, "status must be PENDING or DONE");
    }

    return res.status(200).json({
      cases: await conversationModel.findCollectorCases({
        collectorUserId: req.user.id,
        status,
      }),
    });
  } catch (error) {
    return next(error);
  }
}

async function updateCollectorCase(req, res, next) {
  try {
    let conversationId;

    try {
      conversationId = BigInt(req.params.conversationId);
    } catch (_error) {
      throw createHttpError(400, "conversationId is invalid");
    }

    const collectorStatus = typeof req.body?.collectorStatus === "string"
      ? req.body.collectorStatus.toUpperCase()
      : "";
    const collectorNote = typeof req.body?.collectorNote === "string"
      ? req.body.collectorNote
      : undefined;
    const collectorResult = typeof req.body?.collectorResult === "string"
      ? req.body.collectorResult
      : undefined;

    const conversation = await conversationModel.updateCollectorCase({
      conversationId,
      collectorUserId: req.user.id,
      collectorStatus,
      collectorNote,
      collectorResult,
    });

    if (!conversation) {
      throw createHttpError(404, "Collector case not found");
    }

    return res.status(200).json({
      case: conversation,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getCollectorCases,
  updateCollectorCase,
};
