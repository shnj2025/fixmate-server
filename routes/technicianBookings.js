const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyTechnician } = require("../middlewares/auth");

const router = express.Router();

// the only moves the technician is allowed to make
const ALLOWED_TRANSITIONS = {
  requested: ["accepted", "rejected"],
  accepted: ["in-progress"],
  "in-progress": ["completed"],
};

// GET /api/bookings/technician?status=  -> only this technician's jobs
router.get("/technician", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const db = await getDb();
    const status = String(req.query.status || "");

    const query = { technicianEmail: req.user.email };
    if (
      ["requested", "accepted", "in-progress", "completed"].includes(status)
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
    res.status(500).json({ message: "Failed to load requests" });
  }
});

// PATCH /api/bookings/:id/status  body: { status, finalAmount? }
router.patch("/:id/status", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, finalAmount } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const db = await getDb();

    // only the technician who owns the job can find it
    const booking = await db.collection("bookings").findOne({
      _id: new ObjectId(id),
      technicianEmail: req.user.email,
    });
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const allowed = ALLOWED_TRANSITIONS[booking.status] || [];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        message: `Cannot change status from ${booking.status} to ${status}`,
      });
    }

    const update = { status };

    if (status === "completed") {
      const amount = Number(finalAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res
          .status(400)
          .json({ message: "Final amount must be a number greater than 0" });
      }
      update.finalAmount = amount;
    }

    // filter on the old status too, so two quick clicks cannot skip a step
    const result = await db
      .collection("bookings")
      .updateOne({ _id: booking._id, status: booking.status }, { $set: update });

    if (result.matchedCount === 0) {
      return res.status(409).json({ message: "Booking was already updated" });
    }
    res.json({ message: `Booking marked as ${status}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update status" });
  }
});

module.exports = router;