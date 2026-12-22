const express = require("express");
const router = express.Router()
const authMiddleware =
require('../middlewares/authMiddleware')
const authorize = require("../middlewares/roleMiddleware");

const reportController =
require('../controllers/reportController')

router.get(
    '/report',
    authMiddleware,
    authorize("admin", "manager"),
    reportController.getSalesReport
  )

router.get(
  '/reports/my-sales',
  authMiddleware,
  reportController.mySalesReport
)

router.get(
  '/report/:id',
  authMiddleware,
  authorize("admin", "manager"),
  reportController.getSingleSale
)

module.exports=router;
