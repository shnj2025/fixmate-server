const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyAdmin } = require("../middlewares/auth");

const router = express.Router();

// GET /api/admin/users
router.get("/users", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const users = await db
      .collection("user")
      .find({}, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load users" });
  }
});

// PATCH /api/admin/users/:id/role   body: { role }
router.patch("/users/:id/role", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "User not found" });
    }
    if (!["customer", "technician", "admin"].includes(role)) {
      return res.status(400).json({ message: "Invalid role" });
    }
    // admin cannot change their own role
    if (id === req.user.id) {
      return res
        .status(400)
        .json({ message: "You cannot change your own role" });
    }

    const db = await getDb();
    const result = await db
      .collection("user")
      .updateOne({ _id: new ObjectId(id) }, { $set: { role } });

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json({ message: `Role changed to ${role}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to change role" });
  }
});

// GET /api/admin/bookings?status=
router.get("/bookings", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const status = String(req.query.status || "");
    const query = {};
    if (
      [
        "requested",
        "accepted",
        "in-progress",
        "completed",
        "rejected",
        "cancelled",
      ].includes(status)
    ) {
      query.status = status;
    }
    const bookings = await db
      .collection("bookings")
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();
    res.json(bookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load bookings" });
  }
});

// GET /api/admin/payments  -> all payments + total revenue
router.get("/payments", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const payments = await db
      .collection("payments")
      .find({})
      .sort({ paidAt: -1 })
      .toArray();
    const totalRevenue = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
    res.json({ payments, totalRevenue });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load payments" });
  }
});

// GET /api/admin/stats  -> overview cards and charts
router.get("/stats", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const [totalUsers, totalTechnicians, pendingServices, bookingsByStatus] =
      await Promise.all([
        db.collection("user").countDocuments({}),
        db.collection("user").countDocuments({ role: "technician" }),
        db.collection("services").countDocuments({ approvalStatus: "pending" }),
        db
          .collection("bookings")
          .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
          .toArray(),
      ]);

    res.json({
      totalUsers,
      totalTechnicians,
      pendingServices,
      bookingsByStatus: bookingsByStatus.map((b) => ({
        status: b._id,
        count: b.count,
      })),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load stats" });
  }
});

module.exports = router;