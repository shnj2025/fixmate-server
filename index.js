require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { getDb } = require("./db");

const {
  verifyToken,
  verifyCustomer,
  verifyTechnician,
  verifyAdmin,
} = require("./middlewares/auth");

const servicesRouter = require("./routes/services");

const technicianServicesRouter = require("./routes/technicianServices");
const adminServicesRouter = require("./routes/adminServices");

const bookingsRouter = require("./routes/bookings");

const technicianBookingsRouter = require("./routes/technicianBookings");

const paymentsRouter = require("./routes/payments");

const adminRouter = require("./routes/admin");
const usersRouter = require("./routes/users");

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

// ---------- Routes: services ----------

app.use("/api/services", technicianServicesRouter);
app.use("/api/services", servicesRouter);
app.use("/api/admin/services", adminServicesRouter);

// ---------- Routes: bookings ----------
app.use("/api/bookings", bookingsRouter);

app.use("/api/bookings", technicianBookingsRouter);

// ---------- Routes: payments ----------
app.use("/api/payments", paymentsRouter);

// ---------- Routes: admin and users ----------
app.use("/api/admin", adminRouter);
app.use("/api/users", usersRouter);

// ---------- Temporary test routes (we remove these later) ----------
app.get("/api/test/me", verifyToken, (req, res) => res.json(req.user));
app.get("/api/test/customer", verifyToken, verifyCustomer, (req, res) =>
  res.json({ ok: true })
);
app.get("/api/test/technician", verifyToken, verifyTechnician, (req, res) =>
  res.json({ ok: true })
);
app.get("/api/test/admin", verifyToken, verifyAdmin, (req, res) =>
  res.json({ ok: true })
);

// ---------- Start server ----------
if (require.main === module) {
  app.listen(port, () => {
    console.log(`FixMate server listening on port ${port}`);
  });
}

module.exports = app;