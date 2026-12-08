const env = require("../config/env");
const { getMongoDb } = require("../config/mongo");
const getpayService = require("./getpay.service");
const lineService = require("./line.service");

const DEFAULT_BATCH_LIMIT = 500;
const REMINDER_LOG_COLLECTION = "line_payment_reminder_logs";
let reminderTimer = null;
let lastSchedulerRunKey = "";

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function normalizeText(value) {
  return String(value || "").trim();
}

function findFieldDeep(value, fieldNames) {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findFieldDeep(item, fieldNames);

      if (found !== undefined && found !== null && found !== "") {
        return found;
      }
    }

    return undefined;
  }

  const normalizedNames = fieldNames.map((fieldName) => fieldName.toLowerCase());

  for (const [key, fieldValue] of Object.entries(value)) {
    if (normalizedNames.includes(key.toLowerCase())) {
      return fieldValue;
    }
  }

  for (const fieldValue of Object.values(value)) {
    const found = findFieldDeep(fieldValue, fieldNames);

    if (found !== undefined && found !== null && found !== "") {
      return found;
    }
  }

  return undefined;
}

function normalizeAmount(value) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  const normalized = Number(String(value).replace(/,/g, ""));

  if (!Number.isFinite(normalized)) {
    return normalizeText(value);
  }

  return normalized.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getTimeParts(date = new Date(), timeZone = env.paymentReminderTimezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function getLocalDateKey(date = new Date(), timeZone = env.paymentReminderTimezone) {
  const parts = getTimeParts(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function normalizeDueDateKey(value) {
  if (!value) {
    return "";
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  const text = normalizeText(value);
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const slashMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (slashMatch) {
    const day = slashMatch[1].padStart(2, "0");
    const month = slashMatch[2].padStart(2, "0");
    return `${slashMatch[3]}-${month}-${day}`;
  }

  return "";
}

function formatThaiDate(dateKey) {
  const match = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) {
    return dateKey || "-";
  }

  const date = new Date(`${dateKey}T00:00:00+07:00`);

  return date.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

function getPublicCustomerCitizenId(publicCustomer) {
  return digitsOnly(
    publicCustomer?.citizenId ||
      publicCustomer?.lookupCitizenId ||
      publicCustomer?.customer?.citizenId
  );
}

function getPublicCustomerName(publicCustomer) {
  return (
    normalizeText(publicCustomer?.customer?.publicName) ||
    normalizeText(publicCustomer?.lineDisplayName) ||
    normalizeText(publicCustomer?.displayName) ||
    "ลูกค้า"
  );
}

function getRecordContractId(record) {
  return normalizeText(
    findFieldDeep(record, [
      "CustomerID",
      "ContractNo",
      "ContractNumber",
      "contractNumber",
    ])
  );
}

function getRecordProductName(record) {
  return normalizeText(
    findFieldDeep(record, ["TProductName", "ProductName", "productName"])
  );
}

function getRecordDueDateKey(record) {
  return normalizeDueDateKey(
    findFieldDeep(record, [
      "payment_duedate",
      "PaymentDueDate",
      "paymentDueDate",
      "DueDate",
      "dueDate",
    ])
  );
}

function getRecordBalanceText(record) {
  return normalizeAmount(
    findFieldDeep(record, [
      "Osballance",
      "Osbalance",
      "OSBALANCE",
      "osBalance",
      "outstandingBalance",
      "balance",
    ])
  );
}

function buildDueRecordSummary(record) {
  const contractId = getRecordContractId(record);
  const productName = getRecordProductName(record);
  const balanceText = getRecordBalanceText(record);
  const parts = [];

  if (contractId) {
    parts.push(`สัญญา ${contractId}`);
  }

  if (productName) {
    parts.push(productName);
  }

  if (balanceText) {
    parts.push(`ยอดชำระ ${balanceText} บาท`);
  }

  return parts.join("\n") || "ข้อมูลรายการชำระ";
}

function buildPaymentReminderFlex({ customerName, dueDateKey, dueRecords }) {
  const dueDateText = formatThaiDate(dueDateKey);
  const recordContents = dueRecords.slice(0, 5).map((record) => ({
    type: "box",
    layout: "vertical",
    spacing: "xs",
    margin: "md",
    paddingAll: "12px",
    cornerRadius: "8px",
    backgroundColor: "#F8FAFC",
    contents: [
      {
        type: "text",
        text: buildDueRecordSummary(record),
        size: "sm",
        color: "#111827",
        wrap: true,
      },
    ],
  }));

  return {
    type: "flex",
    altText: `ครบกำหนดชำระวันที่ ${dueDateText}`,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        paddingAll: "18px",
        backgroundColor: "#0F766E",
        contents: [
          {
            type: "text",
            text: "ครบกำหนดชำระวันนี้",
            weight: "bold",
            size: "lg",
            color: "#FFFFFF",
          },
          {
            type: "text",
            text: dueDateText,
            size: "sm",
            color: "#CCFBF1",
            margin: "xs",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "18px",
        contents: [
          {
            type: "text",
            text: `เรียนคุณ ${customerName}`,
            weight: "bold",
            size: "md",
            color: "#111827",
            wrap: true,
          },
          {
            type: "text",
            text: "วันนี้เป็นวันครบกำหนดชำระของท่าน กรุณาตรวจสอบรายการด้านล่างค่ะ",
            size: "sm",
            color: "#374151",
            wrap: true,
            margin: "md",
          },
          ...recordContents,
          {
            type: "text",
            text: "หากท่านชำระเงินแล้ว ต้องขออภัย ณ ที่นี้ด้วยค่ะ",
            size: "xs",
            color: "#6B7280",
            wrap: true,
            margin: "lg",
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        paddingAll: "16px",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#16A34A",
            action: {
              type: "postback",
              label: "ขอ QR ชำระเงิน",
              data: "action=request_payment_qr",
              displayText: "ขอ QR ชำระเงิน",
            },
          },
          {
            type: "button",
            style: "secondary",
            action: {
              type: "message",
              label: "ติดต่อเจ้าหน้าที่",
              text: "ติดต่อเจ้าหน้าที่",
            },
          },
        ],
      },
    },
  };
}

async function hasReminderAlreadySent({ lineUserId, citizenId, dueDateKey }) {
  const db = getMongoDb();
  const existing = await db.collection(REMINDER_LOG_COLLECTION).findOne({
    lineUserId,
    citizenId,
    paymentDueDate: dueDateKey,
    status: "sent",
  });

  return Boolean(existing);
}

async function recordReminderSent({
  lineUserId,
  citizenId,
  dueDateKey,
  dueRecords,
}) {
  const db = getMongoDb();

  await db.collection(REMINDER_LOG_COLLECTION).updateOne(
    {
      lineUserId,
      citizenId,
      paymentDueDate: dueDateKey,
    },
    {
      $set: {
        status: "sent",
        sentAt: new Date(),
        recordCount: dueRecords.length,
        contractIds: dueRecords.map(getRecordContractId).filter(Boolean),
      },
      $setOnInsert: {
        createdAt: new Date(),
      },
    },
    {
      upsert: true,
    }
  );
}

async function recordReminderFailed({ lineUserId, citizenId, dueDateKey, error }) {
  const db = getMongoDb();

  await db.collection(REMINDER_LOG_COLLECTION).updateOne(
    {
      lineUserId,
      citizenId,
      paymentDueDate: dueDateKey,
    },
    {
      $set: {
        status: "failed",
        failedAt: new Date(),
        errorMessage: error?.message || String(error || "Unknown error"),
      },
      $setOnInsert: {
        createdAt: new Date(),
      },
    },
    {
      upsert: true,
    }
  );
}

async function runPaymentDueReminders({
  dateKey = getLocalDateKey(),
  limit = DEFAULT_BATCH_LIMIT,
  dryRun = false,
} = {}) {
  const db = getMongoDb();
  const publicCustomers = await db
    .collection("public_customers")
    .find({
      verified: true,
      lineUserId: { $type: "string", $ne: "" },
    })
    .limit(limit)
    .toArray();
  const summary = {
    dateKey,
    checked: 0,
    matched: 0,
    sent: 0,
    wouldSend: 0,
    skipped: 0,
    failed: 0,
    dryRun: Boolean(dryRun),
  };

  for (const publicCustomer of publicCustomers) {
    summary.checked += 1;

    const lineUserId = normalizeText(publicCustomer.lineUserId);
    const citizenId = getPublicCustomerCitizenId(publicCustomer);

    if (!lineUserId || !citizenId) {
      summary.skipped += 1;
      continue;
    }

    try {
      const getpayData = await getpayService.fetchGetpayByCitizenId(citizenId);
      const records = Array.isArray(getpayData?.records)
        ? getpayData.records
        : [];
      const dueRecords = records.filter(
        (record) => getRecordDueDateKey(record) === dateKey
      );

      if (dueRecords.length === 0) {
        continue;
      }

      summary.matched += 1;

      if (
        await hasReminderAlreadySent({
          lineUserId,
          citizenId,
          dueDateKey: dateKey,
        })
      ) {
        summary.skipped += 1;
        continue;
      }

      if (!dryRun) {
        await lineService.pushMessages(lineUserId, [
          buildPaymentReminderFlex({
            customerName: getPublicCustomerName(publicCustomer),
            dueDateKey: dateKey,
            dueRecords,
          }),
        ]);

        await recordReminderSent({
          lineUserId,
          citizenId,
          dueDateKey: dateKey,
          dueRecords,
        });
      }

      if (dryRun) {
        summary.wouldSend += 1;
      } else {
        summary.sent += 1;
      }
    } catch (error) {
      summary.failed += 1;
      console.error("payment reminder failed", {
        lineUserId,
        citizenId,
        dateKey,
        error: error.message,
      });

      if (!dryRun) {
        await recordReminderFailed({
          lineUserId,
          citizenId,
          dueDateKey: dateKey,
          error,
        });
      }
    }
  }

  return summary;
}

function shouldRunSchedulerNow(date = new Date()) {
  const parts = getTimeParts(date);
  const dateKey = `${parts.year}-${parts.month}-${parts.day}`;
  const timeKey = `${parts.hour}:${parts.minute}`;

  return {
    shouldRun: timeKey === env.paymentReminderTime,
    runKey: `${dateKey} ${timeKey}`,
    dateKey,
  };
}

function hasReachedReminderTime(date = new Date()) {
  const parts = getTimeParts(date);
  const currentMinutes = Number(parts.hour) * 60 + Number(parts.minute);
  const [reminderHour, reminderMinute] = String(env.paymentReminderTime)
    .split(":")
    .map((part) => Number(part));
  const reminderMinutes = reminderHour * 60 + reminderMinute;

  if (!Number.isFinite(currentMinutes) || !Number.isFinite(reminderMinutes)) {
    return false;
  }

  return currentMinutes >= reminderMinutes;
}

function runCatchUpReminderIfNeeded() {
  const now = new Date();

  if (!hasReachedReminderTime(now)) {
    return;
  }

  const dateKey = getLocalDateKey(now);
  const runKey = `${dateKey} catch-up`;

  if (lastSchedulerRunKey === runKey) {
    return;
  }

  lastSchedulerRunKey = runKey;
  runPaymentDueReminders({ dateKey })
    .then((summary) => {
      console.log("payment reminder catch-up completed", summary);
    })
    .catch((error) => {
      console.error("payment reminder catch-up failed", {
        dateKey,
        error: error.message,
      });
    });
}

function startPaymentReminderScheduler() {
  if (!env.paymentReminderEnabled || reminderTimer) {
    return;
  }

  runCatchUpReminderIfNeeded();

  reminderTimer = setInterval(() => {
    const { shouldRun, runKey, dateKey } = shouldRunSchedulerNow();

    if (!shouldRun || lastSchedulerRunKey === runKey) {
      return;
    }

    lastSchedulerRunKey = runKey;
    runPaymentDueReminders({ dateKey })
      .then((summary) => {
        console.log("payment reminder scheduler completed", summary);
      })
      .catch((error) => {
        console.error("payment reminder scheduler failed", {
          dateKey,
          error: error.message,
        });
      });
  }, 30 * 1000);

  console.log(
    `payment reminder scheduler enabled at ${env.paymentReminderTime} ${env.paymentReminderTimezone}`
  );
}

function stopPaymentReminderScheduler() {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
}

module.exports = {
  buildPaymentReminderFlex,
  runPaymentDueReminders,
  startPaymentReminderScheduler,
  stopPaymentReminderScheduler,
};
