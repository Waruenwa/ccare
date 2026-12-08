const fs = require("fs");
const http = require("http");
const path = require("path");

const port = Number(process.env.PORT || 3001);
const publicDir = path.join(__dirname, "public");
const apiTarget = new URL(process.env.API_TARGET_URL || "http://localhost:4001");

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function send(res, statusCode, contentType, body) {
  res.writeHead(statusCode, {
    "Content-Type": contentType,
  });
  res.end(body);
}

function proxyToApi(req, res) {
  const targetUrl = new URL(req.url, apiTarget);
  const headers = {
    ...req.headers,
    host: apiTarget.host,
  };

  const proxyReq = http.request(
    targetUrl,
    {
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("error", (error) => {
    send(
      res,
      502,
      "application/json; charset=utf-8",
      JSON.stringify({ error: error.message || "API proxy failed" })
    );
  });

  req.pipe(proxyReq);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === "/config.js") {
    const host = String(req.headers.host || "");
    const inferredApiBaseUrl = host.includes("-3001.")
      ? `https://${host.replace("-3001.", "-4001.")}`
      : "http://localhost:4001";
    const apiBaseUrl =
      process.env.API_BASE_URL ||
      process.env.PUBLIC_API_BASE_URL ||
      inferredApiBaseUrl;

    send(
      res,
      200,
      "application/javascript; charset=utf-8",
      [
        `window.CCARE_LINE_API_BASE_URL = ${JSON.stringify(apiBaseUrl)};`,
        `window.CCARE_LINE_API_FALLBACK_BASE_URL = "/";`,
        `window.CCARE_LIFF_ID = ${JSON.stringify(
          process.env.LIFF_ID ||
            process.env.PUBLIC_LIFF_ID ||
            "2010763858-RZE20tli"
        )};`,
        "",
      ].join("\n")
    );
    return;
  }

  if (url.pathname === "/health" || url.pathname.startsWith("/api/")) {
    proxyToApi(req, res);
    return;
  }

  const requestedPath =
    url.pathname === "/" || url.pathname === "/line/register"
      ? "/index.html"
      : url.pathname;
  const filePath = path.normalize(path.join(publicDir, requestedPath));

  if (!filePath.startsWith(publicDir)) {
    send(res, 403, "text/plain; charset=utf-8", "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, "text/plain; charset=utf-8", "Not found");
      return;
    }

    send(
      res,
      200,
      contentTypes[path.extname(filePath)] || "application/octet-stream",
      data
    );
  });
});

server.listen(port, () => {
  console.log(`client_line running on http://localhost:${port}`);
});
