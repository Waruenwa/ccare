# Ccare Server

Node.js Express backend for LINE OA Messaging API, LINE Login customer registration, SQL Server persistence through Prisma, and staff authentication through the existing Authentication API.

## Identity Model

There are two separate identities.

Staff identity:

```text
POST http://localhost:5900/login
```

The existing Authentication API owns staff users, passwords, roles, and tokens. This backend does not create a User table, hash passwords, or issue staff JWTs.

Customer identity:

```text
LINE lineUserId
```

Customers do not use the staff login API. Customers are identified by LINE Login OAuth and LINE Messaging API webhook events.

## Install

```bash
cd server
npm install
```

## Environment

Create `.env`:

```bash
copy .env.example .env
```

Required values:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:3000
PUBLIC_BASE_URL=https://2d83-223-27-212-113.ngrok-free.app

DATABASE_URL="sqlserver://localhost:1433;database=Ccare;user=sa;password=ccms;trustServerCertificate=true"

AUTH_API_BASE_URL=http://localhost:5900
AUTH_LOGIN_PATH=/login
AUTH_PROFILE_PATH=/getprofile

LINE_CHANNEL_SECRET=replace_me
LINE_CHANNEL_ACCESS_TOKEN=replace_me

LINE_LOGIN_CHANNEL_ID=2010763858
LINE_LOGIN_CHANNEL_SECRET=replace_me
LINE_LOGIN_CALLBACK_URL=https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/callback
```

Do not commit `.env`. Do not log or expose LINE secrets or tokens.

## SQL Server

Make sure the database exists:

```sql
CREATE DATABASE Ccare;
```

Generate Prisma Client and sync schema:

```bash
npm run prisma:generate
npm run db:push
```

## Run

```bash
npm run dev
```

Server:

```text
http://localhost:4000
```

## LINE Messaging API Webhook

Webhook URL in LINE Official Account Manager:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/webhook
```

With the current local setup, ngrok points to port `3000`, and Next.js rewrites `/api/*` to the backend on port `4000`.

## LINE Login Customer Registration

This flow does not use LIFF SDK or `https://liff.line.me/...`.

Set this callback URL in the LINE Login channel:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/callback
```

Use this URL in the LINE OA Rich Menu register button:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/start
```

Flow:

```text
GET /api/line/customer/login/start
  -> redirects to LINE Login authorize endpoint
  -> LINE redirects back to /api/line/customer/login/callback
  -> backend exchanges code for tokens
  -> backend verifies id_token
  -> backend creates a short-lived in-memory login session
  -> redirects customer to /line/register?lineLoginSession=...
  -> register page posts citizen ID to /api/line/customer/register
```

The `lineUserId` comes from the verified LINE Login `id_token` subject (`sub`). The register endpoint checks the citizen ID against `customer_profiles` and links the verified LINE contact.

## Rich Menu Flow

Recommended LINE OA Rich Menu actions:

```text
A ลงทะเบียน: link -> https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/start
B ติดต่อเจ้าหน้าที่: text -> ติดต่อเจ้าหน้าที่
```

When the customer taps `ติดต่อเจ้าหน้าที่`, LINE sends that text to the webhook. If the LINE user is verified, the backend replies with Quick Reply topic choices. When the customer selects a topic, the backend creates an OPEN conversation with a case number like `CC-20260720-000001` and replies:

```text
รับเรื่องเรียบร้อยแล้ว
เลขเคส: ...
กรุณารอสักครู่ เจ้าหน้าที่กำลังตรวจสอบคิวของคุณ
```

When staff clicks `รับงาน` in the Inbox, the backend assigns the conversation and sends a LINE message telling the customer which staff member is ready to help.

## Public APIs

```text
GET  /health
POST /api/line/webhook
GET  /api/line/webhook-config
GET  /api/line/customer/login/start
GET  /api/line/customer/login/callback
GET  /api/line/customer/login/session/:sessionId
POST /api/line/customer/register
POST /api/auth/login
```

## Protected Staff APIs

```text
GET   /api/auth/me
GET   /api/line/conversations
GET   /api/line/conversations?status=OPEN
GET   /api/line/conversations?assigned=me
GET   /api/line/conversations?assigned=unassigned
GET   /api/line/conversations/:lineUserId/messages
POST  /api/line/conversations/:lineUserId/assign
PATCH /api/line/conversations/:lineUserId/status
POST  /api/line/conversations/:lineUserId/messages
GET   /api/line/customers
```

## Staff Schedule And Availability APIs

Call Center schedule permissions use `req.user.Role_ccare` from the existing Authentication API payload.

```text
Role_ccare=head        schedule manager / supervisor
Role_ccare=callcenter  normal agent
missing or invalid     403 Forbidden
```

Do not create local staff users. Schedule records use the authenticated Auth API user id as `employeeIdentifier`.

### Database Setup

After updating the Prisma schema:

```bash
cd server
npm run prisma:generate
npm run db:push
npm run seed:shifts
```

The SQL Server reference script is also available:

```text
database/004_staff_schedule_availability.sql
```

`npm run seed:shifts` is idempotent and can be run multiple times.

### Shift Templates

```http
GET /api/shift-templates
Authorization: Bearer <token>
```

Allowed: `head`, `callcenter`

Response:

```json
{
  "shiftTemplates": [
    {
      "id": "1",
      "code": "NORMAL",
      "name": "Normal Shift",
      "startTime": "08:30",
      "endTime": "17:30",
      "color": "blue",
      "canReceiveWork": true,
      "isActive": true
    }
  ]
}
```

### Schedule Management

Head only:

```http
GET /api/schedules?weekStart=2026-08-03
GET /api/schedules?weekStart=2026-08-03&employeeIdentifier=EMP001
```

```http
POST /api/schedules
Content-Type: application/json

{
  "employeeIdentifier": "EMP001",
  "scheduleDate": "2026-08-03",
  "shiftTemplateId": "1"
}
```

Duplicate employee/date schedules return `409`.

```http
PATCH /api/schedules/10
Content-Type: application/json

{
  "shiftTemplateId": "2"
}
```

```http
POST /api/schedules/copy-previous-week
Content-Type: application/json

{
  "targetWeekStart": "2026-08-10"
}
```

Response:

```json
{
  "copiedCount": 5,
  "skippedCount": 2
}
```

### Own Schedule

Allowed: `head`, `callcenter`

```http
GET /api/schedules/me?weekStart=2026-08-03
Authorization: Bearer <token>
```

Always returns only the authenticated employee's weekly schedule.

### Availability

Head only:

```http
GET /api/availability
GET /api/availability?status=AVAILABLE
```

Allowed: `head`, `callcenter`

```http
GET /api/availability/me
PATCH /api/availability/me
Content-Type: application/json

{
  "status": "AVAILABLE"
}
```

`AVAILABLE` is accepted only when the authenticated employee has today's schedule, the shift can receive work, and the current Asia/Bangkok time is within assigned shift hours. `BREAK` and `OFFLINE` can be set anytime.

### Supervisor Coverage

Head only:

```http
GET /api/supervisor/coverage?weekStart=2026-08-03
```

Response:

```json
{
  "coverage": [
    {
      "date": "2026-08-03",
      "normalShiftCount": 3,
      "otCoverageCount": 0,
      "offCount": 1,
      "leaveCount": 0,
      "hasEveningCoverage": false,
      "warning": "No staff is scheduled to cover 17:30-20:00."
    }
  ]
}
```

## Sample Customer

The local SQL Server database has one sample customer profile for testing:

```text
Citizen ID: 1111111111111
Name: waruen wanwanich
Phone: 0849893898
Email: waruen.css@gmail.com
```

The current POC checks only the citizen ID during registration. Name, phone, and email from the customer form are optional metadata and do not block verification.
