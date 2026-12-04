const jwt = require("jsonwebtoken");
const { getDb } = require("../db");

// 401 = no valid token
const verifyToken = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const db = await getDb();
    const user = await db.collection("user").findOne({ email: decoded.email });

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role || "customer",
    };
    next();
  } catch (error) {
    return res.status(401).json({ message: "Unauthorized" });
  }
};

// 403 = valid user, wrong role
const requireRole = (role) => (req, res, next) => {
  if (req.user && req.user.role === role) {
    return next();
  }
  return res.status(403).json({ message: "Forbidden" });
};

const verifyCustomer = requireRole("customer");
const verifyTechnician = requireRole("technician");
const verifyAdmin = requireRole("admin");

module.exports = { verifyToken, verifyCustomer, verifyTechnician, verifyAdmin };