const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken, verifyTechnician } = require("../middlewares/auth");

const router = express.Router();

const CATEGORIES = [
  "Smartphone",
  "Laptop & PC",
  "AC",
  "Refrigerator",
  "TV",
  "Washing Machine",
  "Electrical",
];
const MODES = ["Home Visit", "Shop Drop-off"];

// checks the form data and returns { error } or { data }
function validateService(body, existing) {
  const title = String(body.title || "").trim();
  const category = String(body.category || "");
  const description = String(body.description || "").trim();
  const image = String(body.image || existing?.image || "").trim();
  const basePrice = Number(body.basePrice);
  const estimatedDuration = String(body.estimatedDuration || "").trim();
  const serviceMode = String(body.serviceMode || "");
  const serviceArea = String(body.serviceArea || "").trim();

  if (!title) return { error: "Title is required" };
  if (!CATEGORIES.includes(category)) return { error: "Invalid category" };
  if (!description) return { error: "Description is required" };
  if (!image) return { error: "Service image is required" };
  if (!Number.isFinite(basePrice) || basePrice <= 0)
    return { error: "Base price must be a positive number" };
  if (!estimatedDuration) return { error: "Estimated duration is required" };
  if (!MODES.includes(serviceMode)) return { error: "Invalid service mode" };
  if (!serviceArea) return { error: "Service area is required" };

  return {
    data: {
      title,
      category,
      description,
      image,
      basePrice,
      estimatedDuration,
      serviceMode,
      serviceArea,
    },
  };
}

// GET /api/services/my  -> all services of the logged-in technician
router.get("/my", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const db = await getDb();
    const services = await db
      .collection("services")
      .find({ technicianEmail: req.user.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(services);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load your services" });
  }
});

// POST /api/services  -> add a service (starts as pending)
router.post("/", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const { error, data } = validateService(req.body);
    if (error) return res.status(400).json({ message: error });

    const db = await getDb();
    const service = {
      ...data,
      technicianName: req.user.name,
      technicianEmail: req.user.email,
      approvalStatus: "pending",
      isAvailable: true,
      createdAt: new Date(),
    };
    const result = await db.collection("services").insertOne(service);
    res.status(201).json({ ...service, _id: result.insertedId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to add service" });
  }
});

// PATCH /api/services/:id  -> edit own service (goes back to pending)
router.patch("/:id", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Service not found" });
    }

    const db = await getDb();
    const filter = { _id: new ObjectId(id), technicianEmail: req.user.email };
    const existing = await db.collection("services").findOne(filter);
    if (!existing) {
      return res.status(404).json({ message: "Service not found" });
    }

    const { error, data } = validateService(req.body, existing);
    if (error) return res.status(400).json({ message: error });

    await db
      .collection("services")
      .updateOne(filter, { $set: { ...data, approvalStatus: "pending" } });
    res.json({ message: "Service updated and sent for approval again" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update service" });
  }
});

// PATCH /api/services/:id/availability  -> switch on/off (approval unchanged)
router.patch(
  "/:id/availability",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      const { id } = req.params;
      if (!ObjectId.isValid(id)) {
        return res.status(404).json({ message: "Service not found" });
      }
      if (typeof req.body.isAvailable !== "boolean") {
        return res.status(400).json({ message: "isAvailable must be true or false" });
      }

      const db = await getDb();
      const result = await db
        .collection("services")
        .updateOne(
          { _id: new ObjectId(id), technicianEmail: req.user.email },
          { $set: { isAvailable: req.body.isAvailable } }
        );
      if (result.matchedCount === 0) {
        return res.status(404).json({ message: "Service not found" });
      }
      res.json({ message: "Availability updated" });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Failed to update availability" });
    }
  }
);

// DELETE /api/services/:id  -> delete own service
router.delete("/:id", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Service not found" });
    }

    const db = await getDb();
    const result = await db
      .collection("services")
      .deleteOne({ _id: new ObjectId(id), technicianEmail: req.user.email });
    if (result.deletedCount === 0) {
      return res.status(404).json({ message: "Service not found" });
    }
    res.json({ message: "Service deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to delete service" });
  }
});

module.exports = router;