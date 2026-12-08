# client_line

Customer-facing LINE verification UI.

Port:

```powershell
$env:PORT=3001
npm start
```

The page calls `server_line` at `http://localhost:4001` by default.

Flow to try:

1. Fill citizen ID, full name, and phone number.
2. Submit to open LINE Login through `server_line`.
3. The callback returns to `/line/register`.
4. The page submits the real verification request to SQL Server.
