const { getMongoDb } = require("../config/mongo");

async function upsertPublicCustomer(publicCustomer) {
  if (!publicCustomer?.lineUserId) {
    return null;
  }

  const db = getMongoDb();
  const now = new Date();
  const document = {
    ...publicCustomer,
    updatedAt: publicCustomer.updatedAt || now,
  };

  await db.collection("public_customers").updateOne(
    {
      lineUserId: publicCustomer.lineUserId,
    },
    {
      $set: document,
      $setOnInsert: {
        createdAt: now,
      },
    },
    {
      upsert: true,
    }
  );

  return document;
}

async function listPublicCustomers(limit = 50) {
  const db = getMongoDb();

  return db
    .collection("public_customers")
    .find({})
    .sort({ updatedAt: -1 })
    .limit(limit)
    .toArray();
}

async function findPublicCustomerByLineUserId(lineUserId) {
  const db = getMongoDb();

  return db.collection("public_customers").findOne({ lineUserId });
}

module.exports = {
  findPublicCustomerByLineUserId,
  listPublicCustomers,
  upsertPublicCustomer,
};
