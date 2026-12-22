const express = require("express");

const router = express.Router();

const staffTipController = require("../controllers/staffTipController");
const authorize =require("../middlewares/roleMiddleware");
const authMiddleware = require("../middlewares/authMiddleware");

// ==========================================================
// STAFF TIPS
// ==========================================================

// Record new staff tip
router.post(
  "/",
  authMiddleware,
  authorize("admin", "manager", "staff", "cashier"),
  staffTipController.createStaffTip
);

// Get staff tips
router.get(
  "/",
  authMiddleware,
  authorize("admin", "manager", "staff", "cashier"),
  staffTipController.getStaffTips
);

// Mark tip as paid
router.put(
  "/:id/pay",
  authMiddleware,
  authorize("admin", "manager", "staff", "cashier"),
  staffTipController.payStaffTip
);

// Void tip
router.put(
  "/:id/void",
  authMiddleware,
  authorize("admin", "manager", "staff", "cashier"),
  staffTipController.voidStaffTip
);

module.exports = router;