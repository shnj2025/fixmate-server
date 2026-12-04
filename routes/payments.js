const express = require("express");
const Stripe = require("stripe");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyCustomer } = require("../middlewares/auth");

const router = express.Router();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// POST /api/payments/create-checkout-session  body: { bookingId }
router.post(
  "/create-checkout-session",
  verifyToken,
  verifyCustomer,
  async (req, res) => {
    try {
      const { bookingId } = req.body;
      if (!ObjectId.isValid(bookingId)) {
        return res.status(404).json({ message: "Booking not found" });
      }

      const db = await getDb();

      // booking must belong to this customer
      const booking = await db.collection("bookings").findOne({
        _id: new ObjectId(bookingId),
        customerEmail: req.user.email,
      });
      if (!booking) {
        return res.status(404).json({ message: "Booking not found" });
      }
      if (booking.status !== "completed" || booking.paymentStatus !== "unpaid") {
        return res
          .status(400)
          .json({ message: "Only a completed and unpaid booking can be paid" });
      }

      // amount comes from the database, never from the client
      const amountInCents = Math.round(Number(booking.finalAmount) * 100);

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        customer_email: req.user.email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: amountInCents,
              product_data: { name: booking.serviceTitle },
            },
          },
        ],
        metadata: {
          bookingId: booking._id.toString(),
          customerEmail: req.user.email,
        },
        success_url: `${process.env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.CLIENT_URL}/payment/cancel`,
      });

      res.json({ url: session.url });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Failed to start payment" });
    }
  }
);

// GET /api/payments/verify?session_id=...
router.get("/verify", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const sessionId = String(req.query.session_id || "");
    if (!sessionId) {
      return res.status(400).json({ message: "session_id is required" });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== "paid") {
      return res.status(400).json({ message: "Payment not completed" });
    }
    // the session must belong to the logged-in customer
    if (session.metadata?.customerEmail !== req.user.email) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const bookingId = session.metadata.bookingId;
    if (!ObjectId.isValid(bookingId)) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const db = await getDb();

    // already saved? return it (so refreshing the page is safe)
    const existing = await db
      .collection("payments")
      .findOne({ stripeSessionId: session.id });
    if (existing) {
      return res.json(existing);
    }

    const booking = await db.collection("bookings").findOne({
      _id: new ObjectId(bookingId),
      customerEmail: req.user.email,
    });
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const payment = {
      bookingId: booking._id.toString(),
      serviceTitle: booking.serviceTitle,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      technicianName: booking.technicianName,
      technicianEmail: booking.technicianEmail,
      amount: session.amount_total / 100,
      currency: "usd",
      transactionId: session.payment_intent,
      stripeSessionId: session.id,
      paymentStatus: "paid",
      paidAt: new Date(),
    };

    try {
      // unique index on stripeSessionId blocks double saving
      await db.collection("payments").insertOne(payment);
    } catch (err) {
      if (err.code === 11000) {
        const saved = await db
          .collection("payments")
          .findOne({ stripeSessionId: session.id });
        return res.json(saved);
      }
      throw err;
    }

    await db
      .collection("bookings")
      .updateOne({ _id: booking._id }, { $set: { paymentStatus: "paid" } });

    res.json(payment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to verify payment" });
  }
});

// GET /api/payments/my  -> payment history of the logged-in customer
router.get("/my", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const db = await getDb();
    const payments = await db
      .collection("payments")
      .find({ customerEmail: req.user.email })
      .sort({ paidAt: -1 })
      .toArray();
    res.json(payments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load payments" });
  }
});

module.exports = router;