# Ccare Client

Next.js App Router frontend for the Call Center staff inbox and LINE customer registration page.

## Stack

- Next.js App Router
- JavaScript
- Chakra UI
- Backend data only, no mock conversations

## Install

```bash
cd client
npm install
```

## Environment

Create a local environment file:

```bash
copy .env.example .env.local
```

For the current local proxy setup, keep the API base URL blank:

```env
NEXT_PUBLIC_API_BASE_URL=
```

`next.config.js` rewrites `/api/*` to the backend at `http://localhost:4000`.

## Run

For local browser testing:

```bash
npm run dev
```

For ngrok/LINE webview testing, use production mode:

```bash
npm run build
npm run start
```

Open:

```text
http://localhost:3000/login
```

## Staff Login

Staff login is separate from LINE customer identity.

The login page calls:

```text
POST /api/auth/login
```

Request body:

```json
{
  "EUserName": "...",
  "UserPassWord": "..."
}
```

The returned `accessToken` is stored in `sessionStorage` for this proof of concept. Protected requests attach:

```text
Authorization: Bearer <accessToken>
```

## Pages

```text
/login
/inbox
/customers
/line/register
```

## LINE Customer Registration

This frontend no longer uses LIFF SDK or `https://liff.line.me/...`.

Use LINE Login OAuth through the backend:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/start
```

Recommended Rich Menu link:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/start
```

Use this link for the register button only. For the contact staff button, use a LINE OA Rich Menu text action:

```text
ติดต่อเจ้าหน้าที่
```

Flow:

```text
Register menu -> backend login start -> LINE Login -> backend callback -> /line/register
Contact staff menu -> text "ติดต่อเจ้าหน้าที่" -> webhook -> topic quick replies -> staff inbox
```

After LINE Login succeeds, the register page posts:

```text
POST /api/line/customer/register
```

The backend already knows the LINE `lineUserId` from the OAuth callback session.

## Testing Flow

1. Start SQL Server and the backend.
2. Start the frontend with `npm run build` then `npm run start`.
3. Start ngrok to port `3000`.
4. In LINE Developers, set the LINE Login callback URL to:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/callback
```

5. In LINE OA Rich Menu, set the register button link to:

```text
https://2d83-223-27-212-113.ngrok-free.app/api/line/customer/login/start
```

6. Customer taps the Rich Menu, logs in with LINE, enters citizen ID, and submits.
7. Staff opens `/inbox`, sees the new unassigned conversation, claims it, replies, and closes it.
