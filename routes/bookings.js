const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyCustomer } = require("../middlewares/auth");

const router = express.Router();

// POST /api/bookings  -> customer sends a repair request
router.post("/", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const { serviceId, customerPhone, address, preferredDate, problemDescription } =
      req.body;

    if (!ObjectId.isValid(serviceId)) {
      return res.status(404).json({ message: "Service not found" });
    }

    const phone = String(customerPhone || "").trim();
    const addr = String(address || "").trim();
    const problem = String(problemDescription || "").trim();

    if (!phone) return res.status(400).json({ message: "Phone is required" });
    if (!addr) return res.status(400).json({ message: "Address is required" });
    if (problem.length < 20) {
      return res
        .status(400)
        .json({ message: "Problem description must be at least 20 characters" });
    }

    // preferred date must be today or a future date
    const date = new Date(preferredDate);
    if (!preferredDate || isNaN(date.getTime())) {
      return res.status(400).json({ message: "Preferred date is required" });
    }
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    // one day of tolerance so different time zones do not block "today"
    if (date.getTime() < todayUtc - 24 * 60 * 60 * 1000) {
      return res
        .status(400)
        .json({ message: "Preferred date must be today or a future date" });
    }

    const db = await getDb();

    // service must be approved and available
    const service = await db.collection("services").findOne({
      _id: new ObjectId(serviceId),
      approvalStatus: "approved",
      isAvailable: true,
    });
    if (!service) {
      return res.status(404).json({ message: "Service not found" });
    }

    // a technician cannot request their own service
    if (service.technicianEmail === req.user.email) {
      return res
        .status(403)
        .json({ message: "You cannot request your own service" });
    }

    // no two active requests for the same service
    const active = await db.collection("bookings").findOne({
      serviceId: serviceId,
      customerEmail: req.user.email,
      status: { $in: ["requested", "accepted", "in-progress"] },
    });
    if (active) {
      return res
        .status(409)
        .json({ message: "You already have an active request for this service" });
    }

    const booking = {
      serviceId: serviceId,
      serviceTitle: service.title,
      serviceImage: service.image,
      category: service.category,
      basePrice: service.basePrice,
      technicianName: service.technicianName,
      technicianEmail: service.technicianEmail,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: phone,
      address: addr,
      preferredDate: date,
      problemDescription: problem,
      status: "requested",
      finalAmount: service.basePrice,
      paymentStatus: "unpaid",
      createdAt: new Date(),
    };

    const result = await db.collection("bookings").insertOne(booking);
    res.status(201).json({ ...booking, _id: result.insertedId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to send repair request" });
  }
});

// GET /api/bookings/my  -> only the logged-in customer's bookings
router.get("/my", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const db = await getDb();
    const bookings = await db
      .collection("bookings")
      .find({ customerEmail: req.user.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(bookings);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load bookings" });
  }
});

// PATCH /api/bookings/:id/cancel  -> only while status is 'requested'
router.patch("/:id/cancel", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const db = await getDb();
    const booking = await db.collection("bookings").findOne({
      _id: new ObjectId(id),
      customerEmail: req.user.email,
    });
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }
    if (booking.status !== "requested") {
      return res
        .status(400)
        .json({ message: "Only a requested booking can be cancelled" });
    }

    await db
      .collection("bookings")
      .updateOne({ _id: booking._id }, { $set: { status: "cancelled" } });
    res.json({ message: "Booking cancelled" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to cancel booking" });
  }
});

module.exports = router;