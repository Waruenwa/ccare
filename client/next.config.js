const path = require("path");

const nextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://localhost:4000/api/:path*",
      },
      {
        source: "/health",
        destination: "http://localhost:4000/health",
      },
    ];
  },
};

module.exports = nextConfig;
