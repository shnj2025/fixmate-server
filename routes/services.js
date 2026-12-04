const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");

const router = express.Router();

// stops special characters in the search box from breaking the regex
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/services?search=&category=&serviceMode=&sort=&page=&limit=
router.get("/", async (req, res) => {
  try {
    const db = await getDb();

    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "");
    const serviceMode = String(req.query.serviceMode || "");
    const sort = String(req.query.sort || "newest");
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

    // only approved + available services are public
    const query = { approvalStatus: "approved", isAvailable: true };

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      query.$or = [{ title: regex }, { category: regex }];
    }
    if (category) query.category = category;
    if (serviceMode) query.serviceMode = serviceMode;

    const sortOptions = {
      "price-asc": { basePrice: 1, _id: -1 },
      "price-desc": { basePrice: -1, _id: -1 },
      newest: { createdAt: -1, _id: -1 },
    };
    const sortBy = sortOptions[sort] || sortOptions.newest;

    const total = await db.collection("services").countDocuments(query);
    const services = await db
      .collection("services")
      .find(query)
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray();

    res.json({
      services,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load services" });
  }
});

// GET /api/services/:id  (public, only approved + available)
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(404).json({ message: "Service not found" });
    }

    const db = await getDb();
    const service = await db.collection("services").findOne({
      _id: new ObjectId(id),
      approvalStatus: "approved",
      isAvailable: true,
    });

    if (!service) {
      return res.status(404).json({ message: "Service not found" });
    }

    // technician summary for the details page
    const tech = await db
      .collection("user")
      .findOne({ email: service.technicianEmail });

    res.json({
      ...service,
      technician: {
        name: tech?.name || service.technicianName,
        image: tech?.image || "",
        area: tech?.area || "",
        bio: tech?.bio || "",
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to load service" });
  }
});

module.exports = router;