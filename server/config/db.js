const { PrismaClient } = require("@prisma/client");
const { PrismaMssql } = require("@prisma/adapter-mssql");
require("./env");

let prisma;

function getPrisma() {
  if (!prisma) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not configured");
    }

    const adapter = new PrismaMssql(process.env.DATABASE_URL);

    prisma = new PrismaClient({
      adapter,
      log: ["error", "warn"],
    });
  }

  return prisma;
}

async function connectDatabase() {
  const client = getPrisma();
  await client.$connect();
  console.log("SQL Server connection ready");
}

async function disconnectDatabase() {
  if (prisma) {
    await prisma.$disconnect();
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
  getPrisma,
};
