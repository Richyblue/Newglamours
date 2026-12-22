const { Op } = require("sequelize");
const sequelize = require("../config/db");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");
const Product = require("../models/Product");
const Service = require("../models/Service");
const Customer = require("../models/Customer");
const User = require("../models/User");

const SalesReturn = require("../models/SalesReturn");
const SalesReturnItem = require("../models/SalesReturnItem");

// ============================================================
// CREATE RETURN
// ============================================================

exports.createReturn = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const {
      saleId,
      items,
      refundType,
      reason,
      remarks,
    } = req.body;

    // --------------------------------------------------------
    // Validate request
    // --------------------------------------------------------

    if (!saleId) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Sale ID is required",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "At least one item is required for a return",
      });
    }

    if (!refundType) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Refund type is required",
      });
    }

    // --------------------------------------------------------
    // Find original sale
    // --------------------------------------------------------

    const sale = await Sale.findByPk(saleId, {
      include: [
        {
          model: Customer,
          required: false,
        },

        {
          model: SaleItem,
          as: "SaleItems",
          required: false,
        },
      ],
      transaction,
    });

    if (!sale) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Sale not found",
      });
    }

    // --------------------------------------------------------
    // Validate requested return quantities
    // --------------------------------------------------------

    const originalItems = sale.SaleItems || [];
    const matchedOriginalItems = new Map();

    for (const item of items) {
      const quantity = Number(item.quantity || 0);
      const price = Number(item.price || 0);

      if (quantity <= 0) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: "Return quantity must be greater than zero",
        });
      }

      if (price < 0) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: "Return price cannot be negative",
        });
      }

      // ------------------------------------------------------
      // Match returned item with original SaleItem
      // ------------------------------------------------------

      const matchingOriginalItems = originalItems.filter((saleItem) => {
        if (item.SaleItemId) return Number(saleItem.id) === Number(item.SaleItemId);
        if (item.itemType === "product") {
          return saleItem.itemType === "product" &&
            Number(saleItem.ProductId) === Number(item.ProductId);
        }
        if (item.itemType === "service") {
          return saleItem.itemType === "service" &&
            Number(saleItem.ServiceId) === Number(item.ServiceId);
        }
        return false;
      });

      if (!item.SaleItemId && matchingOriginalItems.length > 1) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: "This sale contains the same item on multiple lines. Select the exact sale item before processing the return.",
        });
      }

      const originalItem = matchingOriginalItems[0];

      if (!originalItem) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: "Returned item was not found in the original sale",
        });
      }

      // ------------------------------------------------------
      // Check that return quantity does not exceed sold qty
      // ------------------------------------------------------

      const alreadyReturned = await SalesReturnItem.findAll({
        include: [
          {
            model: SalesReturn,
            where: {
              SaleId: sale.id,
              status: {
                [Op.in]: ["approved", "pending"],
              },
            },
            attributes: [],
          },
        ],

        where: {
          [Op.or]: [
            { SaleItemId: originalItem.id },
            {
              SaleItemId: null,
              itemType: item.itemType,
              ...(item.itemType === "product"
                ? { ProductId: item.ProductId }
                : { ServiceId: item.ServiceId }),
            },
          ],
        },

        transaction,
      });

      const previouslyReturnedQuantity = alreadyReturned.reduce(
        (sum, returnItem) =>
          sum + Number(returnItem.quantity || 0),
        0
      );

      const originalQuantity = Number(originalItem.quantity || 0);
      const saleItemsSubtotal = originalItems.reduce(
        (sum, saleItem) => sum + Number(saleItem.subtotal || 0),
        0
      );
      const saleDiscount = Math.min(
        Math.max(Number(sale.discount || 0), 0),
        saleItemsSubtotal
      );
      const lineDiscount = saleItemsSubtotal > 0
        ? Math.round(
            (saleDiscount * Number(originalItem.subtotal || 0) / saleItemsSubtotal) * 100
          ) / 100
        : 0;
      const originalUnitPrice = Number(originalItem.price || 0);
      const originalUnitDiscount = originalQuantity > 0
        ? lineDiscount / originalQuantity
        : 0;
      const refundableUnitPrice = Math.round(
        Math.max(originalUnitPrice - originalUnitDiscount, 0) * 100
      ) / 100;

      matchedOriginalItems.set(item, {
        originalItem,
        refundableUnitPrice,
      });

      const requestedQuantity = quantity;

      if (
        previouslyReturnedQuantity + requestedQuantity >
        originalQuantity
      ) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: `Return quantity exceeds the available quantity for ${
            item.itemType === "product"
              ? "product"
              : "service"
          }`,
        });
      }
    }

    // --------------------------------------------------------
    // Create return number
    // --------------------------------------------------------

    const returnNumber = `RET-${Date.now()}`;

    let totalRefund = 0;

    // --------------------------------------------------------
    // Create SalesReturn
    // --------------------------------------------------------

    const salesReturn = await SalesReturn.create(
      {
        returnNumber,
        SaleId: sale.id,
        CustomerId: sale.CustomerId || null,
        ProcessedById: req.user?.id || null,
        refundType,
        reason: reason || null,
        remarks: remarks || null,
        totalRefund: 0,
      },
      {
        transaction,
      }
    );

    // --------------------------------------------------------
    // Create return items
    // --------------------------------------------------------

    for (const item of items) {
      const quantity = Number(item.quantity || 0);
      const matched = matchedOriginalItems.get(item);
      const originalItem = matched?.originalItem;
      const price = Number(matched?.refundableUnitPrice || 0);

      if (!originalItem || !Number.isFinite(price) || price < 0) {
        throw new Error("Unable to determine the original sale price for this return item");
      }

      const subtotal = quantity * price;

      totalRefund += subtotal;

      await SalesReturnItem.create(
        {
          SalesReturnId: salesReturn.id,

          // Link the return line to the exact original POS sale line.
          SaleItemId: originalItem.id,

          ProductId:
            item.itemType === "product"
              ? item.ProductId || null
              : null,

          ServiceId:
            item.itemType === "service"
              ? item.ServiceId || null
              : null,

          itemType: item.itemType,

          quantity,

          price,

          subtotal,
        },
        {
          transaction,
        }
      );

      // ------------------------------------------------------
      // Restore PRODUCT stock
      // ------------------------------------------------------

      if (item.itemType === "product") {
        const product = await Product.findByPk(
          item.ProductId,
          {
            transaction,
            lock: transaction.LOCK.UPDATE,
          }
        );

        if (product) {
          product.quantity =
            Number(product.quantity || 0) + quantity;

          await product.save({
            transaction,
          });
        }
      }
    }

    // --------------------------------------------------------
    // Save total refund
    // --------------------------------------------------------

    salesReturn.totalRefund = totalRefund;

    await salesReturn.save({
      transaction,
    });

    // Commission amounts are deliberately not rewritten here. The stored
    // original commission remains the baseline; the management report and
    // commission calculation apply approved returns proportionally. Rewriting
    // the stored amount here would cause returns to be deducted twice.

    // --------------------------------------------------------
    // Commit transaction
    // --------------------------------------------------------

    await transaction.commit();

    return res.status(201).json({
      success: true,
      message: "Return processed successfully",

      salesReturn: {
        id: salesReturn.id,
        returnNumber:
          salesReturn.returnNumber,
        SaleId: salesReturn.SaleId,
        CustomerId:
          salesReturn.CustomerId,
        refundType:
          salesReturn.refundType,
        reason:
          salesReturn.reason,
        remarks:
          salesReturn.remarks,
        totalRefund:
          salesReturn.totalRefund,
        status:
          salesReturn.status,
      },
    });
  } catch (error) {
    // --------------------------------------------------------
    // Rollback transaction
    // --------------------------------------------------------

    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error(
        "ROLLBACK ERROR:",
        rollbackError
      );
    }

    console.error(
      "CREATE RETURN ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ============================================================
// GET ALL RETURNS
// ============================================================

exports.getReturns = async (req, res) => {
  try {
    const {
      status,
      refundType,
      startDate,
      endDate,
    } = req.query;

    const where = {};

    // --------------------------------------------------------
    // Status filter
    // --------------------------------------------------------

    if (status) {
      where.status = status;
    }

    // --------------------------------------------------------
    // Refund type filter
    // --------------------------------------------------------

    if (refundType) {
      where.refundType = refundType;
    }

    // --------------------------------------------------------
    // Date filter
    // --------------------------------------------------------

    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [
          new Date(startDate),
          new Date(`${endDate}T23:59:59`),
        ],
      };
    } else if (startDate) {
      where.createdAt = {
        [Op.gte]: new Date(startDate),
      };
    } else if (endDate) {
      where.createdAt = {
        [Op.lte]: new Date(`${endDate}T23:59:59`),
      };
    }

    // --------------------------------------------------------
    // Get returns
    // --------------------------------------------------------

    const returns =
      await SalesReturn.findAll({
        where,

        include: [
          {
            model: Sale,
            attributes: [
              "id",
              "receiptNumber",
              "totalAmount",
              "paymentMethod",
              "createdAt",
            ],
            required: false,
          },

          {
            model: Customer,
            attributes: [
              "id",
              "fullname",
              "phone",
            ],
            required: false,
          },

          {
            model: User,
            as: "ProcessedBy",
            attributes: [
              "id",
              "fullname",
            ],
            required: false,
          },

          {
            model: SalesReturnItem,
            as: "ReturnItems",
            required: false,

            include: [
              {
                model: Product,
                required: false,
              },

              {
                model: Service,
                required: false,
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
      total: returns.length,
      returns,
    });
  } catch (error) {
    console.error(
      "GET RETURNS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ============================================================
// GET SINGLE RETURN
// ============================================================

exports.getSingleReturn = async (req, res) => {
  try {
    const { id } = req.params;

    const salesReturn =
      await SalesReturn.findByPk(id, {
        include: [
          {
            model: Sale,
            attributes: [
              "id",
              "receiptNumber",
              "totalAmount",
              "paymentMethod",
              "createdAt",
            ],
            required: false,
          },

          {
            model: Customer,
            attributes: [
              "id",
              "fullname",
              "phone",
            ],
            required: false,
          },

          {
            model: User,
            as: "ProcessedBy",
            attributes: [
              "id",
              "fullname",
            ],
            required: false,
          },

          {
            model: SalesReturnItem,
            as: "ReturnItems",
            required: false,

            include: [
              {
                model: Product,
                required: false,
              },

              {
                model: Service,
                required: false,
              },
            ],
          },
        ],
      });

    if (!salesReturn) {
      return res.status(404).json({
        success: false,
        message: "Return not found",
      });
    }

    return res.status(200).json({
      success: true,
      salesReturn,
    });
  } catch (error) {
    console.error(
      "GET SINGLE RETURN ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ============================================================
// DELETE RETURN
// ============================================================

exports.deleteReturn = async (req, res) => {
  const transaction =
    await sequelize.transaction();

  try {
    const { id } = req.params;

    const salesReturn =
      await SalesReturn.findByPk(id, {
        include: [
          {
            model: SalesReturnItem,
            as: "ReturnItems",
            required: false,
          },
        ],

        transaction,
        lock: transaction.LOCK.UPDATE,
      });

    if (!salesReturn) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Return not found",
      });
    }

    // --------------------------------------------------------
    // Do not delete approved returns blindly.
    // They have already affected stock and commission.
    // --------------------------------------------------------

    if (salesReturn.status === "approved") {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message:
          "Approved returns cannot be deleted. Reverse the return instead.",
      });
    }

    await SalesReturnItem.destroy({
      where: {
        SalesReturnId: salesReturn.id,
      },
      transaction,
    });

    await salesReturn.destroy({
      transaction,
    });

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message: "Return deleted successfully",
    });
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      console.error(
        "ROLLBACK ERROR:",
        rollbackError
      );
    }

    console.error(
      "DELETE RETURN ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};