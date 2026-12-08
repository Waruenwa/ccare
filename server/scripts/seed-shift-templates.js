const { disconnectDatabase } = require("../config/db");
const scheduleModel = require("../model/schedule.model");

async function main() {
  await scheduleModel.seedDefaultShiftTemplates();
  console.log("Default shift templates are ready");
}

main()
  .catch((error) => {
    console.error("Failed to seed shift templates", {
      message: error.message,
    });
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
