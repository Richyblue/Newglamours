
const { Op } = require("sequelize");
const { buildSalesDateConditions, getLocalDateString } = require("../utils/salesDateFilter");

const managementReportService = require("../service/managementReportService");
const cashierReportService = require("../service/cashierReportService");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Service = require("../models/Service");
const Staff = require("../models/Staff");
const User = require("../models/User");

// ============================================================
// DATE FILTER HELPER
// Uses an inclusive start date and an exclusive next-day end.
// ============================================================

const applyDateFilter = (where, startDate, endDate) => {
    if (!startDate && !endDate) return;

    const dateFilter = {};

    if (startDate) {
        const start = new Date(`${startDate}T00:00:00`);

        if (Number.isNaN(start.getTime())) {
            throw new Error("Invalid startDate.");
        }

        dateFilter[Op.gte] = start;
    }

    if (endDate) {
        const end = new Date(`${endDate}T00:00:00`);

        if (Number.isNaN(end.getTime())) {
            throw new Error("Invalid endDate.");
        }

        // Exclusive boundary includes the entire end date.
        end.setDate(end.getDate() + 1);
        dateFilter[Op.lt] = end;
    }

    if (
        dateFilter[Op.gte] &&
        dateFilter[Op.lt] &&
        dateFilter[Op.gte] >= dateFilter[Op.lt]
    ) {
        throw new Error("startDate must not be after endDate.");
    }

    // Preserve createdAt filtering for expense records, while sales use the
    // effective reporting date (transactionDate, falling back to createdAt).
    where.createdAt = dateFilter;
    where[Op.and] = [
        ...(where[Op.and] || []),
        ...buildSalesDateConditions({ startDate, endDate }),
    ];
};

// ============================================================
// MANAGEMENT SALES REPORT
// ============================================================

exports.getSalesReport = async (req, res) => {
    try {
        const { startDate, endDate, status } = req.query;

        const where = {};

        applyDateFilter(where, startDate, endDate);

        if (status) {
            const normalizedStatus = String(status).trim().toLowerCase();

            // The main report filters approval state, while the Service
            // Provider Report filters the official sale transaction state.
            // Treat the two status domains separately so `completed` is not
            // incorrectly compared with Sale.approvalStatus.
            if (["approved", "pending", "declined"].includes(normalizedStatus)) {
                where.approvalStatus = normalizedStatus;
            } else if (["completed", "refunded", "voided"].includes(normalizedStatus)) {
                where.status = normalizedStatus;
            }
        }

        const report = await managementReportService(where);

        return res.status(200).json({
            success: true,
            ...report,
        });
    } catch (error) {
        console.error("MANAGEMENT REPORT ERROR:", error);

        return res.status(400).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// MY SALES REPORT
// ============================================================

exports.mySalesReport = async (req, res) => {
    try {
        const userId = req.user.id;

        const {
            period = "today",
            startDate,
            endDate,
        } = req.query;

        const where = {};

        // Cashiers see only sales they recorded.
        // Admins and managers can see all sales.
        if (
            req.user.role !== "admin" &&
            req.user.role !== "manager"
        ) {
            where.RecordedById = userId;
        }

        const now = new Date();

        if (period === "today") {
            const start = new Date(now);
            start.setHours(0, 0, 0, 0);

            const end = new Date(now);
            end.setDate(end.getDate() + 1);
            end.setHours(0, 0, 0, 0);

            where[Op.and] = buildSalesDateConditions({
                startDate: getLocalDateString(start),
                endDate: getLocalDateString(new Date(end.getTime() - 1)),
            });
        } else if (period === "yesterday") {
            const start = new Date(now);
            start.setDate(start.getDate() - 1);
            start.setHours(0, 0, 0, 0);

            const end = new Date(start);
            end.setDate(end.getDate() + 1);

            where[Op.and] = buildSalesDateConditions({
                startDate: getLocalDateString(start),
                endDate: getLocalDateString(new Date(end.getTime() - 1)),
            });
        } else if (period === "week") {
            const start = new Date(now);
            start.setDate(start.getDate() - 7);
            start.setHours(0, 0, 0, 0);

            where[Op.and] = buildSalesDateConditions({
                startDate: getLocalDateString(start),
                endDate: getLocalDateString(now),
            });
        } else if (period === "month") {
            const start = new Date(
                now.getFullYear(),
                now.getMonth(),
                1
            );

            where[Op.and] = buildSalesDateConditions({
                startDate: getLocalDateString(start),
                endDate: getLocalDateString(now),
            });
        } else if (period === "custom") {
            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    message:
                        "startDate and endDate are required for a custom period.",
                });
            }

            applyDateFilter(where, startDate, endDate);
        } else if (
            !["all", "today", "yesterday", "week", "month", "custom"]
                .includes(period)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid report period.",
            });
        }

        const report = await cashierReportService(where);

        const sales = Array.isArray(report?.sales)
            ? report.sales
            : [];

        return res.status(200).json({
            success: true,
            ...report,
            sales: sales.map((sale) => ({
                id: sale.id,
                receiptNumber: sale.receiptNumber,
                customer:
                    sale.Customer?.fullname ||
                    "Walk-in Customer",
                amount: sale.totalAmount,
                paymentMethod: sale.paymentMethod,
                approvalStatus: sale.approvalStatus,
                saleType: sale.saleType,
                CardNumber: sale.CardNumber,
                StandTag: sale.StandTag,
                serviceProvider:
                    sale.ServiceProvider?.User?.fullname || "-",
                    createdAt: sale.createdAt,

                    // Backdated sales: actual date the transaction occurred.
                    // Regular POS sales: null.
                    transactionDate: sale.transactionDate || null,
                    
                    // Identifies whether this was manually backdated.
                    isBackdated: Boolean(sale.transactionDate),
                    saleEntryType: sale.transactionDate
                        ? "Manual / Historical Entry"
                        : "Regular POS Sale",
            })),
        });
    } catch (error) {
        console.error("MY SALES REPORT ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// GET SINGLE SALE
// ============================================================

exports.getSingleSale = async (req, res) => {
    try {
        const { id } = req.params;

        const sale = await Sale.findByPk(id, {
            include: [
                {
                    model: Customer,
                    attributes: ["id", "fullname", "phone"],
                    required: false,
                },
                {
                    model: User,
                    as: "RecordedBy",
                    attributes: ["id", "fullname"],
                    required: false,
                },
                {
                    model: Staff,
                    as: "ServiceProvider",
                    required: false,
                    include: [
                        {
                            model: User,
                            attributes: ["id", "fullname"],
                            required: false,
                        },
                    ],
                },
                {
                    model: SaleItem,
                    as: "SaleItems",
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
                        {
                            model: Staff,
                            as: "ServiceProvider",
                            required: false,
                            include: [
                                {
                                    model: User,
                                    attributes: ["id", "fullname"],
                                    required: false,
                                },
                            ],
                        },
                    ],
                },
            ],
        });

        if (!sale) {
            return res.status(404).json({
                success: false,
                message: "Sale not found.",
            });
        }

        return res.status(200).json({
            success: true,
            sale,
        });
    } catch (error) {
        console.error("GET SINGLE SALE ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
