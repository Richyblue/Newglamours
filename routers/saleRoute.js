const express = require("express");
const router = express.Router();
const authMiddleware = require("../middlewares/authMiddleware");
const authorize =require("../middlewares/roleMiddleware");
const slaesController =require("../controllers/saleController");
const reprintController=require("../controllers/reprintController");



router.post(
    "/sales",
    authMiddleware,
    authorize(
        "admin",
        "manager",
        "cashier",
        "staff"
    ),
    slaesController.createSale
);

router.get(
    "/sales",
    authMiddleware,
    authorize(
        "admin",
        "manager"
    ),
    slaesController.approveSale
);

router.get(
    '/sales/search',
    authMiddleware,
    reprintController.searchSales,
  )
  
  router.get(
    '/sales/reprint/:id',
    authMiddleware,
    reprintController.reprintReceipt,
  )

module.exports = router;
