# server_line

LINE customer-facing call-center service. It receives LINE webhooks, responds
to ordinary conversations, protects customer-specific data, and hands verified
customers to payment and case-management flows.

## Run

```powershell
$env:PORT=4001
npm start
```

```powershell
npm test
```

## Call-center flow

```text
LINE webhook
  -> Load public customer from MongoDB
  -> Classify the message
     -> GREETING / GENERAL: respond normally
     -> PROTECTED: require customer verification
     -> Contact, payment, or case flow: apply its matching business rule
  -> Send the reply through the LINE Messaging API
```

The public LINE read model is stored in MongoDB. Customer verification and case
creation call the internal backend through `/api/internal/line/*`. The LINE
service reads only this public model and does not connect directly to SQL Server.

## Verification policy

`customer-intent.service.js` is the single policy point for whether a customer
must verify identity. This decision is deterministic: Ollama is never used to
grant or deny access to customer data.

| Intent | Examples | Behavior |
| --- | --- | --- |
| `GREETING` | `สวัสดีครับ`, `Hello`, `Hellow`, `Helo`, `Hi` | Reply with a greeting. Do not show the registration link. |
| `GENERAL` | `มีใครอยู่ไหม`, `ช่วยอะไรได้บ้าง`, `อยากคุย` | Continue normal call-center conversation. |
| `PROTECTED` | ยอดค้าง, QR ชำระเงิน, ใบเสร็จ, สัญญา, บัญชี, ข้อมูลส่วนตัว | An unverified customer receives the registration quick-reply. |

When a message includes both a greeting and protected request, such as
`สวัสดีครับ ขอ QR ชำระเงิน`, it is always `PROTECTED`.

## Promotion mockup

The zero-interest promotion is a presentation-only mockup. It does not save an
enrollment or evaluate eligibility.

```text
Customer types "โปรโมชั่น" or taps postback action=view_zero_interest_promotion
  -> Flex Card: โครงการดอกเบี้ย 0%
  -> Customer taps "เข้าร่วมโครงการ"
  -> Flex Card: เจ้าหน้าที่จะตรวจสอบสิทธิ์และติดต่อกลับค่ะ
```

The card builder is `src/services/promotion.service.js`. A Rich Menu promotion
button should send the postback data `action=view_zero_interest_promotion`.

## Main components

| Component | Responsibility |
| --- | --- |
| `src/app.js` | Express routes, LINE webhook processing, registration, payment, case replies, and LINE response dispatch. |
| `src/services/customer-intent.service.js` | Deterministic `GREETING`, `GENERAL`, and `PROTECTED` classification. |
| `src/services/ai-conversation.service.js` | Call-center AI replies after the verification policy has allowed the request. |
| `src/services/line.service.js` | LINE signature verification, reply, push, profile, and LINE Login API calls. |
| `src/services/public-line-customer.service.js` | MongoDB public customer read model. |
| `src/services/internal-line-api.service.js` | Authenticated calls to the internal server for verification and cases. |

## Endpoints

Public customer-facing routes:

```text
GET  /health
GET  /api/line/webhook-config
GET  /api/line/payment-qr/:encodedPayload.png
POST /api/line/webhook
GET  /api/line/customer/login/start
GET  /api/line/customer/login/callback
GET  /api/line/customer/login/session/:sessionId
POST /api/line/customer/login/liff-session
POST /api/line/customer/register
```

Internal and debug routes require the request header
`x-internal-line-token`, whose value must match `INTERNAL_LINE_API_TOKEN`:

```text
GET  /api/line-public/customers
GET  /api/line-public/customers/:lineUserId
GET  /api/line/debug/getpay/:citizenId
GET  /api/line/debug/payment-reminders/run
POST /api/line/debug/payment-reminders/run
GET  /api/line/debug/reply-preview
```

Do not expose `INTERNAL_LINE_API_TOKEN` to the browser or LINE clients.

## Operations notes

- `PUBLIC_FRONTEND_URL` determines the registration URL sent to an unverified customer.
- `PUBLIC_BASE_URL` determines the public webhook and callback URLs.
- `INTERNAL_LINE_API_BASE_URL` points to the internal server.
- `INTERNAL_LINE_API_TOKEN` must be configured in both services with the same value.
- LINE Login state and short-lived registration sessions are currently held in memory. A service restart invalidates them; move them to Redis or MongoDB before running multiple instances.
