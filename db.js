const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();
const { MongoClient, ServerApiVersion } = require("mongodb");

const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: true,
  },
});

let db;
async function getDb() {
  if (!db) {
    await client.connect();
    db = client.db("fixmate");
    // a Stripe session can be saved only once
    await db
      .collection("payments")
      .createIndex({ stripeSessionId: 1 }, { unique: true });
  }
  return db;
}

module.exports = { getDb };