const sequelize = require('../config/db')
const { Op } = require("sequelize");
const {
  ProductConsumption,
  ProductConsumptionItem,
  Product,
  Staff,
  User,
  InventoryMovement,
  Sale
} = require('../models')

// ==========================================
// GENERATE REFERENCE NUMBER
// ==========================================

const generateReferenceNumber = async () => {
  const date = new Date()

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  const prefix = `CON-${year}${month}${day}`

  const count = await ProductConsumption.count({
    where: {
      reference_number: {
        [require('sequelize').Op.like]: `${prefix}%`,
      },
    },
  })

  return `${prefix}-${String(count + 1).padStart(4, '0')}`
}

// ==========================================
// CREATE PRODUCT CONSUMPTION REQUEST
// ==========================================

exports.createProductConsumption = async (req, res) => {
  const transaction = await sequelize.transaction()

  try {
    const {
      staff_id,
      items,
      reason,
      notes,
    } = req.body

    // ==========================================
    // VALIDATE STAFF
    // ==========================================

    if (!staff_id) {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message: 'Staff is required',
      })
    }

    const staff = await Staff.findByPk(
      staff_id,
      { transaction },
    )

    if (!staff) {
      await transaction.rollback()

      return res.status(404).json({
        success: false,
        message: 'Staff not found',
      })
    }

    // ==========================================
    // VALIDATE ITEMS
    // ==========================================

    if (!Array.isArray(items) || items.length === 0) {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message: 'At least one product is required',
      })
    }

    // ==========================================
    // GENERATE REFERENCE
    // ==========================================

    const referenceNumber =
      await generateReferenceNumber()

    // ==========================================
    // CREATE MAIN REQUEST
    // ==========================================

    const consumption =
      await ProductConsumption.create(
        {
          reference_number: referenceNumber,
          staff_id,
          status: 'pending',
          reason: reason || null,
          notes: notes || null,
          requested_at: new Date(),
        },
        { transaction },
      )

    // ==========================================
    // CREATE CONSUMPTION ITEMS
    // ==========================================

    for (const item of items) {
      const {
        product_id,
        quantity,
      } = item

      if (!product_id || !quantity) {
        throw new Error(
          'Each item must have product_id and quantity',
        )
      }

      const product = await Product.findByPk(
        product_id,
        { transaction },
      )

      if (!product) {
        throw new Error(
          `Product with ID ${product_id} not found`,
        )
      }

      const requestedQuantity = Number(quantity)

      if (
        Number.isNaN(requestedQuantity) ||
        requestedQuantity <= 0
      ) {
        throw new Error(
          `Invalid quantity for ${product.name}`,
        )
      }

      // ==========================================
      // CHECK CURRENT STOCK
      // ==========================================

      if (
        Number(product.quantity) <
        requestedQuantity
      ) {
        throw new Error(
          `${product.name} does not have enough stock`,
        )
      }

      // ==========================================
      // GET PRODUCT COST
      // ==========================================

      const unitCost = Number(
        product.costPrice || 0,
      )

      const totalCost =
        unitCost * requestedQuantity

      await ProductConsumptionItem.create(
        {
          consumption_id: consumption.id,
          product_id: product.id,
          quantity: requestedQuantity,
          unit_cost: unitCost,
          total_cost: totalCost,
        },
        { transaction },
      )
    }

    await transaction.commit()

    // ==========================================
    // RETURN COMPLETE REQUEST
    // ==========================================

    const result =
      await ProductConsumption.findByPk(
        consumption.id,
        {
          include: [
            {
              model: Staff,
              as: 'Staff',
              include: [
                {
                  model: User,
                  as: 'User',
                  attributes: [
                    'id',
                    'fullname',
                  ],
                },
              ],
            },

            {
              model: ProductConsumptionItem,
              as: 'Items',
              include: [
                {
                  model: Product,
                  as: 'Product',
                },
              ],
            },
          ],
        },
      )

    return res.status(201).json({
      success: true,
      message:
        'Product consumption request created successfully',
      data: result,
    })
  } catch (error) {
    await transaction.rollback()

    console.error(
      'Create product consumption error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        'Failed to create product consumption request',
    })
  }
}

// ==========================================
// GET ALL CONSUMPTION REQUESTS
// ==========================================

exports.getProductConsumptions = async (req, res) => {
  try {
    const {
      status,
      staff_id,
      unlinked,
    } = req.query;

    const where = {};

    // ------------------------------------------------------
    // STATUS FILTER
    // ------------------------------------------------------
    if (status) {
      where.status = status;
    }

    // ------------------------------------------------------
    // STAFF FILTER
    // ------------------------------------------------------
    if (staff_id) {
      where.staff_id = staff_id;
    }

    // ------------------------------------------------------
    // ONLY CONSUMPTIONS THAT HAVE NOT BEEN BILLED
    // ------------------------------------------------------
    if (unlinked === "true") {
      where.sale_id = {
        [Op.is]: null,
      };
    }

    const consumptions =
      await ProductConsumption.findAll({
        where,

        include: [
          // ------------------------------------------------
          // STAFF
          // ------------------------------------------------
          {
            model: Staff,
            as: "Staff",
            required: false,

            include: [
              {
                model: User,
                attributes: [
                  "id",
                  "fullname",
                  "email",
                  "phone",
                ],
                required: false,
              },
            ],
          },

          // ------------------------------------------------
          // APPROVED BY
          // ------------------------------------------------
          {
            model: User,
            as: "ApprovedBy",
            attributes: [
              "id",
              "fullname",
              "email",
            ],
            required: false,
          },

          // ------------------------------------------------
          // REJECTED BY
          // ------------------------------------------------
          {
            model: User,
            as: "RejectedBy",
            attributes: [
              "id",
              "fullname",
              "email",
            ],
            required: false,
          },

          // ------------------------------------------------
          // SALE
          // ------------------------------------------------
          {
            model: Sale,
            as: "Sale",
            required: false,
            attributes: [
              "id",
              "receiptNumber",
              "totalAmount",
              "paymentMethod",
              "status",
              "createdAt",
            ],
          },

          // ------------------------------------------------
          // CONSUMPTION ITEMS
          // ------------------------------------------------
          {
            model: ProductConsumptionItem,
            as: "Items",
            required: false,

            include: [
              {
                model: Product,
                as: "Product",
                required: false,

                attributes: [
                  "id",
                  "name",
                  "sku",
                  "barcode",
                  "costPrice",
                  "sellingPrice",
                  "quantity",
                  "productType",
                  "status",
                  "image",
                ],
              },
            ],
          },
        ],

        order: [
          ["createdAt", "DESC"],
        ],
      });

    return res.status(200).json({
      success: true,
      count: consumptions.length,
      consumptions,
    });
  } catch (error) {
    console.error(
      "GET PRODUCT CONSUMPTIONS ERROR:",
      error,
    );

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        "Failed to retrieve product consumptions",
    });
  }
};
// ==========================================
// GET ONE CONSUMPTION REQUEST
// ==========================================

exports.getProductConsumption = async (
  req,
  res,
) => {
  try {
    const { id } = req.params

    const consumption =
      await ProductConsumption.findByPk(
        id,
        {
          include: [
            // ==========================================
            // STAFF + USER
            // ==========================================

            {
              model: Staff,
              as: 'Staff',
              include: [
                {
                  model: User,
                  as: 'User',
                  attributes: [
                    'id',
                    'fullname',
                  ],
                },
              ],
            },

            // ==========================================
            // APPROVED BY
            // ==========================================

            {
              model: User,
              as: 'ApprovedBy',
              attributes: [
                'id',
                'fullname',
              ],
              required: false,
            },

            // ==========================================
            // REJECTED BY
            // ==========================================

            {
              model: User,
              as: 'RejectedBy',
              attributes: [
                'id',
                'fullname',
              ],
              required: false,
            },

            // ==========================================
            // PRODUCTS
            // ==========================================

            {
              model: ProductConsumptionItem,
              as: 'Items',
              include: [
                {
                  model: Product,
                  as: 'Product',
                },
              ],
            },
          ],
        },
      )

    if (!consumption) {
      return res.status(404).json({
        success: false,
        message:
          'Product consumption record not found',
      })
    }

    return res.status(200).json({
      success: true,
      data: consumption,
    })
  } catch (error) {
    console.error(
      'Get product consumption error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message:
        'Failed to fetch product consumption',
      error: error.message,
    })
  }
}

// ==========================================
// APPROVE PRODUCT CONSUMPTION
// ==========================================

exports.approveProductConsumption = async (
  req,
  res,
) => {
  const transaction =
    await sequelize.transaction()

  try {
    const { id } = req.params

    // ==========================================
    // USER APPROVING REQUEST
    // ==========================================

    const approvedBy = req.user.id

    // ==========================================
    // GET CONSUMPTION
    // ==========================================

    const consumption =
      await ProductConsumption.findByPk(
        id,
        {
          include: [
            {
              model: ProductConsumptionItem,
              as: 'Items',
            },
          ],
          transaction,
          lock: transaction.LOCK.UPDATE,
        },
      )

    // ==========================================
    // CHECK REQUEST EXISTS
    // ==========================================

    if (!consumption) {
      await transaction.rollback()

      return res.status(404).json({
        success: false,
        message:
          'Product consumption record not found',
      })
    }

    // ==========================================
    // CHECK STATUS
    // ==========================================

    if (consumption.status !== 'pending') {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message:
          `This request has already been ${consumption.status}`,
      })
    }

    // ==========================================
    // CHECK REQUEST HAS ITEMS
    // ==========================================

    if (
      !consumption.Items ||
      consumption.Items.length === 0
    ) {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message:
          'This consumption request has no products',
      })
    }

    // ==========================================
    // CHECK STOCK
    // ==========================================

    for (const item of consumption.Items) {
      const product =
        await Product.findByPk(
          item.product_id,
          {
            transaction,
            lock: transaction.LOCK.UPDATE,
          },
        )

      if (!product) {
        throw new Error(
          `Product ${item.product_id} no longer exists`,
        )
      }

      if (
        Number(product.quantity) <
        Number(item.quantity)
      ) {
        throw new Error(
          `${product.name} does not have enough stock. Available: ${product.quantity}, Requested: ${item.quantity}`,
        )
      }
    }

    // ==========================================
    // DEDUCT STOCK + CREATE MOVEMENT
    // ==========================================

    for (const item of consumption.Items) {
      const product =
        await Product.findByPk(
          item.product_id,
          {
            transaction,
            lock: transaction.LOCK.UPDATE,
          },
        )

      if (!product) {
        throw new Error(
          `Product ${item.product_id} no longer exists`,
        )
      }

      // ==========================================
      // CAPTURE STOCK BEFORE
      // ==========================================

      const quantityBefore =
        Number(product.quantity)

      // ==========================================
      // CALCULATE NEW STOCK
      // ==========================================

      const quantityAfter =
        quantityBefore -
        Number(item.quantity)

      // ==========================================
      // DEDUCT STOCK
      // ==========================================

      product.quantity = quantityAfter

      await product.save({
        transaction,
      })

      // ==========================================
      // CREATE INVENTORY MOVEMENT
      // ==========================================

      await InventoryMovement.create(
        {
          product_id: product.id,

          movement_type: 'staff_usage',

          // Negative because stock is going out
          quantity:
            -Number(item.quantity),

          quantity_before:
            quantityBefore,

          quantity_after:
            quantityAfter,

          unit_cost:
            Number(item.unit_cost || 0),

          total_cost:
            Number(item.total_cost || 0),

          reference_type:
            'product_consumption',

          reference_id:
            consumption.id,

          staff_id:
            consumption.staff_id,

          performed_by:
            approvedBy,

          reason:
            consumption.reason ||
            'Staff product usage',

          notes:
            consumption.notes || null,

          movement_date:
            new Date(),
        },
        {
          transaction,
        },
      )
    }

    // ==========================================
    // APPROVE REQUEST
    // ==========================================

    consumption.status = 'approved'

    consumption.approved_by =
      approvedBy

    consumption.approved_at =
      new Date()

    await consumption.save({
      transaction,
    })

    // ==========================================
    // COMMIT EVERYTHING
    // ==========================================

    await transaction.commit()

    // ==========================================
    // FETCH UPDATED RECORD
    // ==========================================

    const result =
      await ProductConsumption.findByPk(
        consumption.id,
        {
          include: [
            // ==========================================
            // STAFF + USER
            // ==========================================

            {
              model: Staff,
              as: 'Staff',
              include: [
                {
                  model: User,
                  as: 'User',
                  attributes: [
                    'id',
                    'fullname',
                  ],
                },
              ],
            },

            // ==========================================
            // APPROVED BY
            // ==========================================

            {
              model: User,
              as: 'ApprovedBy',
              attributes: [
                'id',
                'fullname',
              ],
              required: false,
            },

            // ==========================================
            // PRODUCTS
            // ==========================================

            {
              model: ProductConsumptionItem,
              as: 'Items',
              include: [
                {
                  model: Product,
                  as: 'Product',
                },
              ],
            },
          ],
        },
      )

    return res.status(200).json({
      success: true,
      message:
        'Product consumption approved successfully',
      data: result,
    })
  } catch (error) {
    // ==========================================
    // ROLLBACK EVERYTHING
    // ==========================================

    await transaction.rollback()

    console.error(
      'Approve product consumption error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        'Failed to approve product consumption',
    })
  }
}

// ==========================================
// REJECT PRODUCT CONSUMPTION
// ==========================================

exports.rejectProductConsumption = async (
  req,
  res,
) => {
  try {
    const { id } = req.params

    const {
      rejection_reason,
    } = req.body

    const rejectedBy = req.user.id

    const consumption =
      await ProductConsumption.findByPk(id)

    if (!consumption) {
      return res.status(404).json({
        success: false,
        message:
          'Product consumption record not found',
      })
    }

    // ==========================================
    // CHECK STATUS
    // ==========================================

    if (consumption.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message:
          `This request has already been ${consumption.status}`,
      })
    }

    // ==========================================
    // REJECT
    // ==========================================

    consumption.status = 'rejected'

    consumption.rejected_by =
      rejectedBy

    consumption.rejected_at =
      new Date()

    consumption.rejection_reason =
      rejection_reason || null

    await consumption.save()

    return res.status(200).json({
      success: true,
      message:
        'Product consumption rejected successfully',
      data: consumption,
    })
  } catch (error) {
    console.error(
      'Reject product consumption error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message:
        'Failed to reject product consumption',
      error: error.message,
    })
  }
}