const { MongoClient } = require("mongodb");
const mongoEnv = require("./mongo-env");

let client;
let db;

async function connectMongo() {
  if (!client) {
    client = new MongoClient(mongoEnv.mongoUri);
    await client.connect();
    db = client.db(mongoEnv.mongoDbName);
    await createIndexes();
    console.log(`MongoDB connection ready: ${mongoEnv.mongoDbName}`);
  }

  return db;
}

async function createIndexes() {
  const database = db || client.db(mongoEnv.mongoDbName);

  await database.collection("public_customers").createIndex(
    {
      lineUserId: 1,
    },
    {
      unique: true,
      name: "uq_public_customers_line_user_id",
    }
  );
  await database.collection("public_customers").createIndex(
    {
      internalCustomerId: 1,
    },
    {
      name: "idx_public_customers_internal_customer_id",
    }
  );
  await database.collection("line_payment_reminder_logs").createIndex(
    {
      lineUserId: 1,
      citizenId: 1,
      paymentDueDate: 1,
    },
    {
      unique: true,
      name: "uq_line_payment_reminder_once_per_due_date",
    }
  );
}

function getMongoDb() {
  if (!db) {
    throw new Error("MongoDB is not connected");
  }

  return db;
}

async function disconnectMongo() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

module.exports = {
  connectMongo,
  disconnectMongo,
  getMongoDb,
};
