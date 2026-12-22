
const { Op, fn, col, literal } = require("sequelize");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");
const Staff = require("../models/Staff");
const User = require("../models/User");

exports.getStaffSalesSummary = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { startDate, endDate } = req.query;

    const validDate = (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(new Date(`${value}T00:00:00`).getTime()) &&
      new Date(`${value}T00:00:00`).toISOString().slice(0, 10) === value;

    if (
      (startDate && !validDate(startDate)) ||
      (endDate && !validDate(endDate))
    ) {
      return res.status(400).json({
        success: false,
        message: "Dates must use YYYY-MM-DD format.",
      });
    }

    if (startDate && endDate && startDate > endDate) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be after end date.",
      });
    }

    // Report only completed and approved sales.
    const saleWhere = {
      status: "completed",
      approvalStatus: "approved",
    };

    if (startDate || endDate) {
      saleWhere.createdAt = {};

      if (startDate) {
        saleWhere.createdAt[Op.gte] =
          new Date(`${startDate}T00:00:00`);
      }

      if (endDate) {
        saleWhere.createdAt[Op.lte] =
          new Date(`${endDate}T23:59:59.999`);
      }
    }

    // Load staff and their associated user records.
    const staffRecords = await Staff.findAll({
      attributes: ["id", "UserId"],
      include: [
        {
          model: User,
          attributes: ["id", "fullname"],
          required: false,
        },
      ],
    });

    const staffMap = new Map();

    for (const staff of staffRecords) {
      const person = staff.toJSON();

      staffMap.set(String(person.id), {
        staffId: person.id,
        staffName:
          person.User?.fullname ||
          `Staff #${person.id}`,
        totalSales: 0,
        totalTransactions: 0,
        totalItems: 0,
      });
    }

    if (staffMap.size === 0) {
      return res.status(200).json({
        success: true,
        filters: {
          startDate: startDate || null,
          endDate: endDate || null,
        },
        totals: {
          totalSales: 0,
          totalTransactions: 0,
          totalItems: 0,
        },
        data: [],
      });
    }

    // Aggregate SaleItems by the staff member who performed each item.
    const rows = await SaleItem.findAll({
      attributes: [
        "ServiceProviderId",
        [
          fn(
            "SUM",
            literal(
              "COALESCE(`SaleItem`.`subtotal`, `SaleItem`.`quantity` * `SaleItem`.`price`, 0)"
            )
          ),
          "totalSales",
        ],
        [
          fn(
            "COUNT",
            fn("DISTINCT", col("SaleId"))
          ),
          "totalTransactions",
        ],
        [
          fn("SUM", col("quantity")),
          "totalItems",
        ],
      ],
      where: {
        ServiceProviderId: {
          [Op.in]: Array.from(staffMap.keys()),
        },
      },
      include: [
        {
          model: Sale,
          required: true,
          attributes: [],
          where: saleWhere,
        },
      ],
      group: ["ServiceProviderId"],
      raw: true,
    });

    for (const row of rows) {
      const staff = staffMap.get(
        String(row.ServiceProviderId)
      );

      if (!staff) continue;

      staff.totalSales = Number(row.totalSales || 0);
      staff.totalTransactions = Number(
        row.totalTransactions || 0
      );
      staff.totalItems = Number(row.totalItems || 0);
    }

    const data = Array.from(staffMap.values()).sort(
      (a, b) => b.totalSales - a.totalSales
    );

    // Transaction counts are per staff member and may overlap
    // when a sale contains items handled by multiple providers.
    const totals = {
      totalSales: Number(
        data.reduce((sum, staff) => sum + staff.totalSales, 0)
          .toFixed(2)
      ),
      totalTransactions: data.reduce(
        (sum, staff) => sum + staff.totalTransactions,
        0
      ),
      totalItems: data.reduce(
        (sum, staff) => sum + staff.totalItems,
        0
      ),
    };

    return res.status(200).json({
      success: true,
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
      totals,
      data,
    });
  } catch (error) {
    console.error("Staff sales summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to generate staff sales summary.",
    });
  }
};
