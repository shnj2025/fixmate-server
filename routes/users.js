const express = require("express");
const { ObjectId } = require("mongodb");
const { getDb } = require("../db");
const { verifyToken } = require("../middlewares/auth");

const router = express.Router();

// PATCH /api/users/profile  -> update own profile (email and role are never changed)
router.patch("/profile", verifyToken, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const phone = String(req.body.phone || "").trim();
    const area = String(req.body.area || "").trim();
    const bio = String(req.body.bio || "").trim();
    const image = String(req.body.image || "").trim();

    if (!name) {
      return res.status(400).json({ message: "Name is required" });
    }

    const update = { name, phone, area, bio, updatedAt: new Date() };
    if (image) update.image = image;

    const db = await getDb();
    await db
      .collection("user")
      .updateOne({ _id: new ObjectId(req.user.id) }, { $set: update });

    res.json({ message: "Profile updated", ...update });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update profile" });
  }
});

module.exports = router;