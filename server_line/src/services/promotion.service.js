const VIEW_ZERO_INTEREST_PROMOTION_ACTION = "view_zero_interest_promotion";
const JOIN_ZERO_INTEREST_PROMOTION_ACTION = "join_zero_interest_promotion";

function isPromotionText(value) {
  const text = String(value || "").trim().toLowerCase();

  return /โปรโมชั่น|โปรโมชัน|ดอกเบี้ย\s*0\s*%|ดอกเบี้ยศูนย์/.test(text);
}

function buildZeroInterestPromotionFlex() {
  return {
    type: "flex",
    altText: "โครงการดอกเบี้ย 0%",
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        paddingAll: "20px",
        backgroundColor: "#0F766E",
        contents: [
          {
            type: "text",
            text: "โปรโมชันพิเศษ",
            size: "sm",
            color: "#CCFBF1",
          },
          {
            type: "text",
            text: "ดอกเบี้ย 0%",
            size: "xxl",
            weight: "bold",
            color: "#FFFFFF",
            margin: "sm",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "เข้าร่วมโครงการเพื่อรับสิทธิ์ดอกเบี้ย 0%",
            size: "lg",
            weight: "bold",
            color: "#111827",
            wrap: true,
          },
          {
            type: "text",
            text: "เจ้าหน้าที่จะตรวจสอบเงื่อนไขและสิทธิ์ของลูกค้าก่อนติดต่อกลับ",
            size: "sm",
            color: "#4B5563",
            wrap: true,
            margin: "md",
          },
          {
            type: "separator",
            margin: "lg",
          },
          {
            type: "text",
            text: "เงื่อนไขเป็นไปตามที่บริษัทกำหนด",
            size: "xs",
            color: "#6B7280",
            margin: "lg",
            wrap: true,
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "16px",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#16A34A",
            action: {
              type: "postback",
              label: "เข้าร่วมโครงการ",
              data: `action=${JOIN_ZERO_INTEREST_PROMOTION_ACTION}`,
              displayText: "เข้าร่วมโครงการดอกเบี้ย 0%",
            },
          },
        ],
      },
    },
  };
}

function buildZeroInterestEnrollmentConfirmationFlex() {
  return {
    type: "flex",
    altText: "รับเรื่องเข้าร่วมโครงการแล้ว",
    contents: {
      type: "bubble",
      size: "mega",
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "24px",
        contents: [
          {
            type: "text",
            text: "รับเรื่องเรียบร้อยแล้ว",
            size: "xl",
            weight: "bold",
            color: "#15803D",
            align: "center",
          },
          {
            type: "text",
            text: "โครงการดอกเบี้ย 0%",
            size: "lg",
            weight: "bold",
            color: "#111827",
            align: "center",
            margin: "md",
          },
          {
            type: "text",
            text: "เจ้าหน้าที่จะตรวจสอบสิทธิ์และติดต่อกลับค่ะ",
            size: "sm",
            color: "#4B5563",
            align: "center",
            wrap: true,
            margin: "lg",
          },
        ],
      },
    },
  };
}

module.exports = {
  JOIN_ZERO_INTEREST_PROMOTION_ACTION,
  VIEW_ZERO_INTEREST_PROMOTION_ACTION,
  buildZeroInterestEnrollmentConfirmationFlex,
  buildZeroInterestPromotionFlex,
  isPromotionText,
};
