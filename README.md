# Ccare Call Center Handoff

This project is split into two apps:

- `client`: Next.js 16 + Chakra UI frontend.
- `server`: Express + Prisma + SQL Server backend.

The root folder is not currently a git repository. Run commands inside `client` or `server`.

## Current Product Shape

This is a Call Center service platform with LINE inbox/case handling plus call center staff schedule management.

Recent work completed:

- PR10: Role-based dashboards for Call Center Head and agents.
- PR11: Shift coverage, leave replacement, and weekly schedule approval.
- PR12: AI-first LINE handoff base using Ollama/Qwen with `AI` and `HUMAN` conversation modes.

## Role Model

The app must use the existing Auth API. Do not create a local staff user table.

The important field from the Auth API is:

```text
role_ccare / Role_ccare
```

Supported values:

```text
head        Call Center Head / supervisor
callcenter  normal Call Center agent
```

Frontend helper:

```text
client/lib/roles.js
```

Backend middleware:

```text
server/middleware/callcenter-role.middleware.js
```

Login redirects:

```text
head        -> /team-dashboard
callcenter  -> /my-work
fallback    -> /inbox or /dashboard depending on page guard
```

## Main Routes

Head:

```text
/team-dashboard   ภาพรวมวันนี้: today's staffing readiness and case counts
/customers        LINE Customers: read-only LINE applicants/customers and contact history
/staff-schedule   จัดตารางเวร: shifts, OT, leave, sick leave, weekend coverage, replacements
/hr-report        สรุปส่ง HR: monthly OT/weekend/leave summary and export
```

Agent:

```text
/my-work       งานของฉัน: daily workspace for availability, waiting queue, and accepted cases
/my-schedule   ตารางของฉัน: personal roster only
/inbox         LINE inbox / chat handling after accepting a case
```

Important PR11 business rule:

```text
Agents accept cases themselves from the waiting queue.
Head does not assign or reassign cases.
Head does not accept, reply to, close, or otherwise modify LINE cases.
```

Do not re-add head case assignment controls unless the business rule changes again.

## PR10 Role Permissions

Head is a Supervisor / Monitor role only:

```text
role_ccare === "head"
```

Head can view all cases, conversations, conversation history, staff availability, staff schedules, coverage, and workload statistics.
Head can manage schedules, leave, sick leave, OT, weekend coverage, and replacement staff.

Head must not:

```text
reply to LINE conversations
accept waiting queue cases
change case ownership
assign or reassign cases
send LINE messages
update case status
access LINE Inbox as an operator
```

Head sidebar:

```text
ภาพรวมวันนี้
LINE Customers
จัดตารางเวร
สรุปส่ง HR
```

LINE Customers is not an inbox for Head. It is a read-only view of LINE applicants/customers, profile details, verification status, company/contract summary, latest contact date, and contact history.

Call Center agent behavior:

```text
role_ccare === "callcenter"
```

Agents can access LINE Inbox, accept unassigned waiting cases themselves, reply to assigned/accepted LINE conversations, and update their own case status.
Agents cannot edit team schedules, access Head monitoring pages, access LINE Customers, or view all staff workload.

Agent sidebar:

```text
งานของฉัน
ตารางของฉัน
LINE
3CX (เร็ว ๆ นี้ / disabled until implemented)
Email (เร็ว ๆ นี้ / disabled until implemented)
```

Agent UX rules:

- `/my-work` is the only place for work availability controls and case workflow.
- `/my-schedule` is read-only personal roster only.
- Do not show cases, case counts, or availability controls in `/my-schedule`.
- Agents can accept waiting queue work only when they have a current `NORMAL`, `OT`, or `WEEKEND` schedule today and their availability is `AVAILABLE`.
- Agents with `LEAVE`, `SICK`, `OFF`, no schedule, or outside shift hours must not be eligible to accept waiting work.

## Schedule Types

Shift templates are stored in `shift_templates`.

Active schedule types:

```text
NORMAL   08:30-17:30
OT       08:30-20:00, includes normal day plus OT 17:30-20:00
WEEKEND  default 08:30-17:30, time can be edited per schedule
LEAVE    personal leave, cannot receive work
SICK     sick leave, cannot receive work
OFF      day off, cannot receive work
```

Legacy templates `SICK_LEAVE`, `PERSONAL_LEAVE`, and `VACATION` are made inactive by the seed logic, but some compatibility checks still recognize them.

Run after schema updates:

```powershell
cd server
npm run prisma:generate
npm run db:push
npm run seed:shifts
```

## Schedule Data Model

Prisma schema:

```text
server/prisma/schema.prisma
```

Important models:

```text
EmployeeSchedule
ScheduleWeek
EmployeeAvailability
ShiftTemplate
```

PR11 added these `EmployeeSchedule` fields:

```text
startTime
endTime
note
replacementForScheduleId
```

PR11 added `ScheduleWeek`:

```text
weekStartDate
status: DRAFT | APPROVED | LOCKED
approvedBy
approvedAt
lockedBy
lockedAt
```

Reference SQL migration:

```text
server/database/005_schedule_coverage_approval.sql
```

Apply this migration or use `npm run db:push` before testing schedule UI against a real DB.

## Schedule Rules

Only `role_ccare === "head"` can edit team schedules.

Only `role_ccare === "callcenter"` can view their own schedule through `/my-schedule`.

Editing rules:

- New or edited schedules make the week `DRAFT`.
- Head can click `Approve Week`.
- An `APPROVED` week can still be edited; editing changes it back to `DRAFT`.
- A `LOCKED` week cannot be edited from the normal UI.

Coverage rules are intentionally simple and configurable in code:

```text
server/services/schedule.service.js
COVERAGE_REQUIREMENTS
```

Current rules:

- Monday-Friday need at least one `NORMAL` staff.
- Monday-Friday need at least one `OT` staff.
- Saturday/Sunday need at least one `WEEKEND` staff.

Coverage response includes:

```text
scheduledStaffCount
normalShiftCount
otCoverageCount
weekendShiftCount
leaveSickCount
coverageStatus: Covered | Needs Coverage
missingCoverage: [...]
```

## Replacement Flow

In `/staff-schedule`, when Head changes a working shift to `LEAVE` or `SICK`:

1. The original schedule is changed to leave/sick.
2. The UI shows `Replacement Required`.
3. Head selects another employee.
4. The UI checks whether that replacement already has a schedule on the same date.
5. If no conflict, it creates a replacement schedule with:

```text
replacementForScheduleId = original schedule id
note = Replacing <employee> - <leave/sick code>
```

The weekly grid displays:

```text
Covering <original employee>
Covered by <replacement employee>
```

## Availability Is Separate

Availability is live operational state:

```text
AVAILABLE
BREAK
OFFLINE
```

It is not payroll time and should not be used as schedule planning.

`AVAILABLE` is allowed only when the logged-in employee has today's working schedule and current Bangkok time is inside the assigned schedule start/end time.

## Important Frontend Files

```text
client/app/login/page.js
client/components/AppShell.js
client/app/team-dashboard/page.js
client/app/case-monitor/page.js
client/app/staff-schedule/page.js
client/app/my-work/page.js
client/app/my-schedule/page.js
client/lib/api.js
client/lib/roles.js
```

## Important Backend Files

```text
server/controller/schedule.controller.js
server/routes/schedule.routes.js
server/services/schedule.service.js
server/services/ollama.service.js
server/services/ai-conversation.service.js
server/model/schedule.model.js
server/model/conversation.model.js
server/model/message.model.js
server/middleware/callcenter-role.middleware.js
server/services/auth.service.js
server/prisma/schema.prisma
server/database/005_schedule_coverage_approval.sql
server/database/006_ai_conversation_mode.sql
server/tests/ai-conversation.service.test.js
server/tests/schedule.service.test.js
server/tests/callcenter-role.middleware.test.js
```

## Schedule APIs

Head only:

```text
GET  /api/schedules?weekStart=YYYY-MM-DD
POST /api/schedules
PATCH /api/schedules/:id
POST /api/schedules/copy-previous-week
GET  /api/schedule-week?weekStart=YYYY-MM-DD
POST /api/schedule-week/approve
GET  /api/supervisor/coverage?weekStart=YYYY-MM-DD
GET  /api/availability
GET  /api/line/customers
```

Head and agent read-only/shared:

```text
GET   /api/shift-templates
GET   /api/line/conversations
GET   /api/line/conversations/:lineUserId/messages
```

Agent only:

```text
GET   /api/schedules/me?weekStart=YYYY-MM-DD
GET   /api/availability/me
PATCH /api/availability/me
GET   /api/line/dashboard
POST  /api/line/conversations/:lineUserId/assign
PATCH /api/line/conversations/:lineUserId/status
PATCH /api/line/conversations/:lineUserId/mode
POST  /api/line/conversations/:lineUserId/messages
```

`POST /api/line/conversations/:lineUserId/assign` also enforces today's schedule and `AVAILABLE` status before accepting waiting work.

`PATCH /api/line/conversations/:lineUserId/mode` switches an assigned conversation between:

```json
{
  "conversationMode": "AI"
}
```

or:

```json
{
  "conversationMode": "HUMAN"
}
```

Only the assigned call center agent can switch mode. Switching back to `AI` must be an explicit staff action.

Example create replacement schedule:

```json
{
  "employeeIdentifier": "sutida.s",
  "scheduleDate": "2026-08-03",
  "shiftTemplateId": "2",
  "replacementForScheduleId": "10",
  "note": "Replacing narin.c - SICK"
}
```

## LINE Case Flow

Do not change LINE flow unless explicitly requested.

Current expected flow:

- Customer contacts via LINE.
- If the LINE contact is not verified, the backend keeps the existing registration prompt flow.
- If the LINE contact is verified, an open conversation/case is created with `conversationMode = AI` by default.
- LINE webhook signature verification is preserved.
- The webhook returns HTTP 200 immediately, then stores/processes text messages asynchronously.
- In `AI` mode, the backend stores the inbound message, loads only the latest 10-20 messages for context, calls Ollama/Qwen, stores the AI response, and pushes it back through the existing LINE messaging service.
- In `HUMAN` mode, AI does not call Ollama and does not send automatic replies.
- If the customer requests a human agent, the conversation switches to `HUMAN`, remains `OPEN`, keeps `assignedUserId = null`, and becomes visible in the waiting queue.
- Agents accept unassigned human work themselves from the inbox/waiting queue.
- Head monitors workload and staffing but does not assign/reassign cases.

AI safety rules:

- Reply in Thai by default.
- Be concise and polite.
- AI can answer general questions from the configured prompt.
- AI must not invent customer, contract, payment, debt, or personal information.
- Customer-specific data can be sent only when verified internal/API data is available.
- If verified internal data is unavailable, say that a staff member must check it.
- Escalate complaints, legal threats, payment disputes, and sensitive personal-data requests to a human agent.

Operational notes:

- Waiting queue counts only `OPEN`, unassigned, `HUMAN` conversations.
- AI conversations remain stored but do not appear as waiting human work.
- LINE duplicate retry protection uses `line_event_id` and `line_message_id`.
- Ollama timeout or error is logged and escalates the conversation to `HUMAN`.

Relevant files:

```text
server/controller/line.controller.js
server/model/conversation.model.js
server/model/message.model.js
server/routes/line.routes.js
server/services/ollama.service.js
server/services/ai-conversation.service.js
client/app/inbox/page.js
client/components/ConversationList.js
```

## Dev Commands

Client:

```powershell
cd client
npm install
npm run dev
npm run build
```

Server:

```powershell
cd server
npm install
npm run dev
npm test
npm run prisma:generate
npm run db:push
npm run seed:shifts
```

Gemini AI (set these values in `server/.env`, then restart the server):

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_private_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS=90000
```

Create the key at https://aistudio.google.com/apikey. Keep it in `server/.env`, which is ignored by Git.
Both chat replies and customer intent classification use the selected provider.

Test the real AI from a terminal without sending LINE messages or reading customer data:

```powershell
cd server
npm run test:ai
# Or send one message:
npm run test:ai -- "คุณช่วยอะไรได้บ้าง"
```

The interactive test uses the CCare system prompt and keeps conversation history until `/exit`.
Private account requests show a verification notice; this test does not retrieve account data.
It makes real API requests and uses the project's quota.
For LINE testing, run `npm run dev`, point LINE's webhook to
`<PUBLIC_BASE_URL>/api/line/webhook`, enable webhooks, and send a general question
to the LINE Official Account. The conversation must be in `AI` mode.
A greeting alone may receive a fixed template rather than a generated answer.
Database access and LINE credentials must also be configured for the full LINE flow.

Ollama local AI (set `AI_PROVIDER=ollama` to switch back):

```env
OLLAMA_BASE_URL=http://10.25.11.133:7200
OLLAMA_MODEL=scb10x/llama3.1-typhoon2-8b-instruct:latest
OLLAMA_TIMEOUT_MS=90000
```

Keep Ollama bound to a local/private network address. Do not expose port `7200` publicly.

Known local ports from current setup:

```text
client  http://localhost:3000
server  http://localhost:4000
```

## Validation Last Run

After PR11 changes, these passed:

```powershell
cd server
npm test

cd client
npm run build
```

`npx prisma generate` was also run after schema changes.

## Notes For Future Work

- Future payroll/HR export work should not treat availability as payroll time.
- If schedule coverage rules change, update `COVERAGE_REQUIREMENTS` in `server/services/schedule.service.js`.
- If adding DB fields, update Prisma schema, add a SQL file under `server/database`, then run Prisma generate.
- The current UI uses Chakra components and lucide icons. Keep the operational pages dense and clear, not landing-page style.
# ccare
