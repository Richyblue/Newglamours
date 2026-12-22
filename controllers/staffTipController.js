const { Op } = require("sequelize");

const StaffTip = require("../models/StaffTip");
const Staff = require("../models/Staff");
const User = require("../models/User");
const Customer = require("../models/Customer");
const Sale = require("../models/Sale");

// ==========================================================
// CREATE / RECORD STAFF TIP
// POST /api/v1/staff-tips
// ==========================================================
exports.createStaffTip = async (req, res) => {
  try {
    const {
      staffId,
      customerId,
      saleId,
      amount,
      paymentMethod,
      note,
    } = req.body;

    // ------------------------------------------------------
    // Validate staff
    // ------------------------------------------------------
    if (!staffId) {
      return res.status(400).json({
        success: false,
        message: "Staff member is required",
      });
    }

    // ------------------------------------------------------
    // Validate amount
    // ------------------------------------------------------
    if (
      amount === undefined ||
      amount === null ||
      amount === "" ||
      Number(amount) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Tip amount must be greater than zero",
      });
    }

    // ------------------------------------------------------
    // Validate payment method
    // ------------------------------------------------------
    const allowedPaymentMethods = [
      "cash",
      "pos",
      "transfer",
    ];

    if (!allowedPaymentMethods.includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method",
      });
    }

    // ------------------------------------------------------
    // Check staff exists
    // ------------------------------------------------------
    const staff = await Staff.findByPk(staffId, {
      include: [
        {
          model: User,
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
            "role",
            "isActive",
          ],
        },
      ],
    });

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff member not found",
      });
    }

    // ------------------------------------------------------
    // Optional customer validation
    // ------------------------------------------------------
    if (customerId) {
      const customer = await Customer.findByPk(customerId);

      if (!customer) {
        return res.status(404).json({
          success: false,
          message: "Customer not found",
        });
      }
    }

    // ------------------------------------------------------
    // Optional sale validation
    // ------------------------------------------------------
    if (saleId) {
      const sale = await Sale.findByPk(saleId);

      if (!sale) {
        return res.status(404).json({
          success: false,
          message: "Sale not found",
        });
      }
    }

    // ------------------------------------------------------
    // Get authenticated user
    // ------------------------------------------------------
    const recordedById =
      req.user?.id ||
      req.user?.userId ||
      req.user?.user_id;

    if (!recordedById) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user not found",
      });
    }

    // ------------------------------------------------------
    // Verify recording user exists
    // ------------------------------------------------------
    const recordingUser = await User.findByPk(recordedById);

    if (!recordingUser) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    // ------------------------------------------------------
    // Create tip
    // ------------------------------------------------------
    const tip = await StaffTip.create({
      staffId,
      customerId: customerId || null,
      saleId: saleId || null,
      amount: Number(amount),
      paymentMethod,
      note: note || null,
      status: "recorded",
      recordedById,
    });

    // ------------------------------------------------------
    // Return complete record
    // ------------------------------------------------------
    const createdTip = await StaffTip.findByPk(tip.id, {
      include: [
        {
          model: Staff,
          as: "Staff",
          include: [
            {
              model: User,
              attributes: [
                "id",
                "fullname",
                "phone",
                "email",
                "role",
              ],
            },
          ],
        },
        {
          model: Customer,
          as: "Customer",
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
          ],
        },
        {
          model: Sale,
          as: "Sale",
          attributes: [
            "id",
            "receiptNumber",
            "totalAmount",
          ],
        },
        {
          model: User,
          as: "RecordedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },
      ],
    });

    return res.status(201).json({
      success: true,
      message: "Staff tip recorded successfully",
      tip: createdTip,
    });
  } catch (error) {
    console.error("Create Staff Tip Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to record staff tip",
      error: error.message,
    });
  }
};


// ==========================================================
// GET STAFF TIPS
// GET /api/v1/staff-tips
// ==========================================================
exports.getStaffTips = async (req, res) => {
  try {
    const {
      staffId,
      status,
      paymentMethod,
      startDate,
      endDate,
      search,
    } = req.query;

    const where = {};

    // ------------------------------------------------------
    // Filter by staff
    // ------------------------------------------------------
    if (staffId) {
      where.staffId = staffId;
    }

    // ------------------------------------------------------
    // Filter by status
    // ------------------------------------------------------
    if (status) {
      where.status = status;
    }

    // ------------------------------------------------------
    // Filter by payment method
    // ------------------------------------------------------
    if (paymentMethod) {
      where.paymentMethod = paymentMethod;
    }

    // ------------------------------------------------------
    // Date filtering
    // ------------------------------------------------------
    if (startDate || endDate) {
      where.createdAt = {};

      if (startDate) {
        where.createdAt[Op.gte] = new Date(
          `${startDate} 00:00:00`
        );
      }

      if (endDate) {
        where.createdAt[Op.lte] = new Date(
          `${endDate} 23:59:59`
        );
      }
    }

    // ------------------------------------------------------
    // Search
    // ------------------------------------------------------
    const staffInclude = {
      model: Staff,
      as: "Staff",
      required: false,
      include: [
        {
          model: User,
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
            "role",
          ],
        },
      ],
    };

    if (search) {
      staffInclude.required = true;

      staffInclude.include[0].where = {
        fullname: {
          [Op.like]: `%${search}%`,
        },
      };
    }

    // ------------------------------------------------------
    // Fetch tips
    // ------------------------------------------------------
    const tips = await StaffTip.findAll({
      where,

      include: [
        staffInclude,

        {
          model: Customer,
          as: "Customer",
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
          ],
        },

        {
          model: Sale,
          as: "Sale",
          attributes: [
            "id",
            "receiptNumber",
            "totalAmount",
          ],
        },

        {
          model: User,
          as: "RecordedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },

        {
          model: User,
          as: "PaidBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },

        {
          model: User,
          as: "VoidedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },
      ],

      order: [
        ["createdAt", "DESC"],
      ],
    });

    // ------------------------------------------------------
    // Summary
    // ------------------------------------------------------
    const totalRecorded = tips.reduce(
      (sum, tip) => sum + Number(tip.amount || 0),
      0
    );

    const totalPaid = tips
      .filter((tip) => tip.status === "paid")
      .reduce(
        (sum, tip) => sum + Number(tip.amount || 0),
        0
      );

    const totalPending = tips
      .filter((tip) => tip.status === "recorded")
      .reduce(
        (sum, tip) => sum + Number(tip.amount || 0),
        0
      );

    return res.status(200).json({
      success: true,
      count: tips.length,

      summary: {
        totalRecorded,
        totalPaid,
        totalPending,
      },

      tips,
    });
  } catch (error) {
    console.error("Get Staff Tips Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch staff tips",
      error: error.message,
    });
  }
};


// ==========================================================
// PAY STAFF TIP
// PUT /api/v1/staff-tips/:id/pay
// ==========================================================
exports.payStaffTip = async (req, res) => {
  try {
    const { id } = req.params;

    // ------------------------------------------------------
    // Get authenticated user
    // ------------------------------------------------------
    const paidById =
      req.user?.id ||
      req.user?.userId ||
      req.user?.user_id;

    if (!paidById) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user not found",
      });
    }

    // ------------------------------------------------------
    // Find tip
    // ------------------------------------------------------
    const tip = await StaffTip.findByPk(id);

    if (!tip) {
      return res.status(404).json({
        success: false,
        message: "Staff tip not found",
      });
    }

    // ------------------------------------------------------
    // Prevent paying already-paid tip
    // ------------------------------------------------------
    if (tip.status === "paid") {
      return res.status(400).json({
        success: false,
        message: "This staff tip has already been paid",
      });
    }

    // ------------------------------------------------------
    // Prevent paying voided tip
    // ------------------------------------------------------
    if (tip.status === "voided") {
      return res.status(400).json({
        success: false,
        message: "A voided staff tip cannot be paid",
      });
    }

    // ------------------------------------------------------
    // Verify paying user
    // ------------------------------------------------------
    const payingUser = await User.findByPk(paidById);

    if (!payingUser) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    // ------------------------------------------------------
    // Pay tip
    // ------------------------------------------------------
    await tip.update({
      status: "paid",
      paidById,
      paidAt: new Date(),
    });

    // ------------------------------------------------------
    // Return updated record
    // ------------------------------------------------------
    const updatedTip = await StaffTip.findByPk(id, {
      include: [
        {
          model: Staff,
          as: "Staff",
          include: [
            {
              model: User,
              attributes: [
                "id",
                "fullname",
                "phone",
                "email",
                "role",
              ],
            },
          ],
        },

        {
          model: Customer,
          as: "Customer",
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
          ],
        },

        {
          model: User,
          as: "RecordedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },

        {
          model: User,
          as: "PaidBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Staff tip marked as paid successfully",
      tip: updatedTip,
    });
  } catch (error) {
    console.error("Pay Staff Tip Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to pay staff tip",
      error: error.message,
    });
  }
};


// ==========================================================
// VOID STAFF TIP
// PUT /api/v1/staff-tips/:id/void
// ==========================================================
exports.voidStaffTip = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    // ------------------------------------------------------
    // Validate reason
    // ------------------------------------------------------
    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "Void reason is required",
      });
    }

    // ------------------------------------------------------
    // Get authenticated user
    // ------------------------------------------------------
    const voidedById =
      req.user?.id ||
      req.user?.userId ||
      req.user?.user_id;

    if (!voidedById) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user not found",
      });
    }

    // ------------------------------------------------------
    // Find tip
    // ------------------------------------------------------
    const tip = await StaffTip.findByPk(id);

    if (!tip) {
      return res.status(404).json({
        success: false,
        message: "Staff tip not found",
      });
    }

    // ------------------------------------------------------
    // Prevent voiding paid tip
    // ------------------------------------------------------
    if (tip.status === "paid") {
      return res.status(400).json({
        success: false,
        message: "A paid staff tip cannot be voided",
      });
    }

    // ------------------------------------------------------
    // Prevent duplicate void
    // ------------------------------------------------------
    if (tip.status === "voided") {
      return res.status(400).json({
        success: false,
        message: "This staff tip is already voided",
      });
    }

    // ------------------------------------------------------
    // Verify user
    // ------------------------------------------------------
    const voidingUser = await User.findByPk(voidedById);

    if (!voidingUser) {
      return res.status(401).json({
        success: false,
        message: "User account not found",
      });
    }

    // ------------------------------------------------------
    // Void tip
    // ------------------------------------------------------
    await tip.update({
      status: "voided",
      voidedById,
      voidedAt: new Date(),
      voidReason: reason.trim(),
    });

    // ------------------------------------------------------
    // Return updated record
    // ------------------------------------------------------
    const updatedTip = await StaffTip.findByPk(id, {
      include: [
        {
          model: Staff,
          as: "Staff",
          include: [
            {
              model: User,
              attributes: [
                "id",
                "fullname",
                "phone",
                "email",
                "role",
              ],
            },
          ],
        },

        {
          model: Customer,
          as: "Customer",
          attributes: [
            "id",
            "fullname",
            "phone",
            "email",
          ],
        },

        {
          model: User,
          as: "RecordedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },

        {
          model: User,
          as: "VoidedBy",
          attributes: [
            "id",
            "fullname",
            "role",
          ],
        },
      ],
    });

    return res.status(200).json({
      success: true,
      message: "Staff tip voided successfully",
      tip: updatedTip,
    });
  } catch (error) {
    console.error("Void Staff Tip Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to void staff tip",
      error: error.message,
    });
  }
};