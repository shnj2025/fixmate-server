const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyAdmin } = require("../middlewares/auth");

const router = express.Router();

// GET /api/admin/services?status=pending  -> all services, pending first
router.get("/", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const status = String(req.query.status || "");

    const query = {};
    if (["pending", "approved", "rejected"].includes(status)) {
      query.approvalStatus = status;
    }

    const services = await db
      .collection("services")
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    // show pending services first
    services.sort(
      (a, b) =>
        (b.approvalStatus === "pending") - (a.approvalStatus === "pending")
    );

    res.json(services);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load services" });
  }
});

// PATCH /api/admin/services/:id/approval  body: { approvalStatus }
router.patch("/:id/approval", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { approvalStatus } = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Service not found" });
    }
    if (!["approved", "rejected"].includes(approvalStatus)) {
      return res
        .status(400)
        .json({ message: "approvalStatus must be approved or rejected" });
    }

    const db = await getDb();
    const result = await db
      .collection("services")
      .updateOne({ _id: new ObjectId(id) }, { $set: { approvalStatus } });

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: "Service not found" });
    }
    res.json({ message: `Service ${approvalStatus}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update approval" });
  }
});

module.exports = router;