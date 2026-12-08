module.exports = {
  mongoUri: process.env.MONGODB_URI || "mongodb://localhost:27017",
  mongoDbName: process.env.MONGODB_DB || "ccare_line_public",
};
