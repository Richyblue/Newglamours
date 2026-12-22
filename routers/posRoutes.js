
const express = require("express");

const router = express.Router();

const posController = require("../controllers/posController");
const authorize = require("../middlewares/roleMiddleware");
const authMiddleware = require("../middlewares/authMiddleware");

/*
|--------------------------------------------------------------------------
| Create POS Sale
|--------------------------------------------------------------------------
| Existing POS sale endpoint - unchanged
*/
router.post(
  "/sales",
  authMiddleware,
  authorize("cashier", "admin", "manager", "staff"),
  posController.createPOSSale
);

/*
|--------------------------------------------------------------------------
| Submit Manual Sale
|--------------------------------------------------------------------------
| Admin, manager, cashier and staff can submit manual sales.
*/
router.post(
  "/manual-sales",
  authMiddleware,
  authorize("cashier", "admin", "manager", "staff"),
  posController.submitManualSale
);

/*
|--------------------------------------------------------------------------
| Get Manual Sales
|--------------------------------------------------------------------------
| Only the business owner (admin) can view submissions.
*/
router.get(
  "/manual-sales",
  authMiddleware,
  authorize("admin"),
  posController.getManualSales
);

/*
|--------------------------------------------------------------------------
| Approve Manual Sale
|--------------------------------------------------------------------------
| Only the business owner (admin) can approve.
*/
router.post(
  "/manual-sales/:id/approve",
  authMiddleware,
  authorize("admin"),
  posController.approveManualSale
);

/*
|--------------------------------------------------------------------------
| Reject Manual Sale
|--------------------------------------------------------------------------
| Only the business owner (admin) can reject.
*/
router.post(
  "/manual-sales/:id/reject",
  authMiddleware,
  authorize("admin"),
  posController.rejectManualSale
);

module.exports = router;
