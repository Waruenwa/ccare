const express = require("express");
const cors = require("cors");
const { connectDatabase, disconnectDatabase } = require("./config/db");
const env = require("./config/env");
const authRoutes = require("./routes/auth.routes");
const lineRoutes = require("./routes/line.routes");
const collectorRoutes = require("./routes/collector.routes");
const internalLineRoutes = require("./routes/internal-line.routes");
const scheduleRoutes = require("./routes/schedule.routes");
const armaRoutes = require("./routes/arma.routes");
const chatRoutes = require("./routes/chat.routes");
const errorHandler = require("./middleware/error.middleware");
const scheduleModel = require("./model/schedule.model");

const app = express();

app.use(
  cors({
    origin: env.clientOrigin,
  })
);

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/line", lineRoutes);
app.use("/api/arma", armaRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/collector", collectorRoutes);
app.use("/api/internal/line", internalLineRoutes);
app.use("/api", scheduleRoutes);

app.use(errorHandler);

async function startServer() {
  try {
    await connectDatabase();
    await scheduleModel.seedDefaultShiftTemplates();

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port}`);
      if (env.publicWebhookUrl) {
        console.log(`LINE webhook URL: ${env.publicWebhookUrl}`);
      }
    });
  } catch (error) {
    console.error("Failed to start server", {
      name: error.name,
    });
    process.exit(1);
  }
}

process.on("SIGINT", async () => {
  await disconnectDatabase();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await disconnectDatabase();
  process.exit(0);
});

startServer();
