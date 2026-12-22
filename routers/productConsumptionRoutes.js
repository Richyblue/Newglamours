const express = require('express')

const router = express.Router()

const {
  createProductConsumption,
  getProductConsumptions,
  getProductConsumption,
  approveProductConsumption,
  rejectProductConsumption,
} = require('../controllers/productConsumptionController')

const authMiddleware = require('../middlewares/authMiddleware')

router.post(
  '/',
  authMiddleware,
  createProductConsumption,
)

router.get(
  '/',
  authMiddleware,
  getProductConsumptions,
)

router.get(
  '/:id',
  authMiddleware,
  getProductConsumption,
)

router.patch(
  '/:id/approve',
  authMiddleware,
  approveProductConsumption,
)

router.patch(
  '/:id/reject',
  authMiddleware,
  rejectProductConsumption,
)

module.exports = router