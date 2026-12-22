const express = require("express");

const router = express.Router();

const businessHoursController = require("../controllers/businessHoursController");

// Get all business hours (weekly schedule)
router.get(
  "/",
  businessHoursController.getBusinessHours
);

// Update business hours (weekly schedule)
router.put(
  "/",
  businessHoursController.updateBusinessHours
);

// Get today's business hours (for attendance kiosk)
router.get(
  "/today",
  businessHoursController.getTodayBusinessHours
);

module.exports = router;