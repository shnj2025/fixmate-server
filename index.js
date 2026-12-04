const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);


require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion } = require("mongodb");

const app = express();
const port = process.env.PORT || 5000;

// ---------- Middlewares ----------
const allowedOrigins = [
  "http://localhost:3000",
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

// ---------- MongoDB connection ----------
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let db;
async function getDb() {
  if (!db) {
    await client.connect();
    db = client.db("fixmate");
  }
  return db;
}

// ---------- Routes ----------
app.get("/", (req, res) => {
  res.send("FixMate server is running");
});

app.get("/api/health", async (req, res) => {
  try {
    const database = await getDb();
    await database.command({ ping: 1 });
    res.json({ ok: true, message: "Database connected" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, message: "Database connection failed" });
  }
});

// ---------- Start server ----------
if (require.main === module) {
  app.listen(port, () => {
    console.log(`FixMate server listening on port ${port}`);
  });
}

module.exports = app;