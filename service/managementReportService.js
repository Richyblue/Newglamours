
const { Op } = require("sequelize");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");
const Product = require("../models/Product");
const Service = require("../models/Service");
const Customer = require("../models/Customer");
const Staff = require("../models/Staff");
const User = require("../models/User");
const SalesReturn = require("../models/SalesReturn");
const SalesReturnItem = require("../models/SalesReturnItem");
const Commission = require("../models/Commission");
const Expense = require("../models/Expense");
const { getManualSaleMetadata, buildSaleDateMetadata } = require("../utils/manualSaleMetadata");

// ============================================================
// HELPERS
// ============================================================

const toNumber = (value) => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
};

const roundMoney = (value) =>
    Number(toNumber(value).toFixed(2));

const itemType = (item) =>
    String(item?.itemType || "").toLowerCase();

const saleItemsOf = (sale) =>
    sale?.SaleItems || [];

const returnsOf = (sale) =>
    sale?.SalesReturns || sale?.salesReturns || [];

const getStaffName = (staff) =>
    staff?.User?.fullname ||
    staff?.user?.fullname ||
    "-";

// ============================================================
// RETURN ALLOCATION
// ============================================================

function distributeReturns(saleItems, returnItems) {
    const states = saleItems.map((item) => ({
        item,
        quantity: Math.max(toNumber(item.quantity), 0),
        subtotal: Math.max(toNumber(item.subtotal), 0),
        returnedQuantity: 0,
    }));

    for (const returned of returnItems) {
        let remaining = Math.max(
            toNumber(returned.quantity),
            0
        );

        if (!remaining) continue;

        let candidates = [];

        // Prefer exact SaleItemId matching.
        if (toNumber(returned.SaleItemId) > 0) {
            candidates = states.filter(
                (state) =>
                    toNumber(state.item.id) ===
                    toNumber(returned.SaleItemId)
            );
        } else {
            // Legacy fallback for older return records.
            candidates = states.filter((state) => {
                if (
                    itemType(state.item) !==
                    itemType(returned)
                ) {
                    return false;
                }

                if (itemType(returned) === "product") {
                    return (
                        toNumber(state.item.ProductId) ===
                        toNumber(returned.ProductId)
                    );
                }

                if (itemType(returned) === "service") {
                    return (
                        toNumber(state.item.ServiceId) ===
                        toNumber(returned.ServiceId)
                    );
                }

                return false;
            });
        }

        for (const state of candidates) {
            if (remaining <= 0) break;

            const available = Math.max(
                state.quantity - state.returnedQuantity,
                0
            );

            const allocated = Math.min(
                available,
                remaining
            );

            state.returnedQuantity += allocated;
            remaining -= allocated;
        }
    }

    return states;
}

// ============================================================
// DISCOUNT ALLOCATION
// ============================================================

function allocateDiscount(states, discount) {
    const total = states.reduce(
        (sum, state) => sum + state.subtotal,
        0
    );

    const discountAmount = Math.min(
        Math.max(toNumber(discount), 0),
        total
    );

    let allocated = 0;

    return states.map((state, index) => {
        const lineDiscount =
            index === states.length - 1
                ? Math.max(
                    discountAmount - allocated,
                    0
                )
                : total > 0
                    ? roundMoney(
                        discountAmount *
                        state.subtotal /
                        total
                    )
                    : 0;

        allocated += lineDiscount;

        const unitPrice =
            state.quantity > 0
                ? state.subtotal / state.quantity
                : 0;

        const discountPerUnit =
            state.quantity > 0
                ? lineDiscount / state.quantity
                : 0;

        const remainingQuantity = Math.max(
            state.quantity - state.returnedQuantity,
            0
        );

        const netUnitRevenue = Math.max(
            unitPrice - discountPerUnit,
            0
        );

        return {
            ...state,
            remainingQuantity,
            lineDiscount,
            remainingRevenue:
                netUnitRevenue * remainingQuantity,
            originalUnitPrice: unitPrice,
        };
    });
}

// ============================================================
// MANAGEMENT REPORT SERVICE
// ============================================================

const managementReportService = async (where = {}) => {

    // --------------------------------------------------------
    // 1. LOAD APPROVED SALES
    // --------------------------------------------------------

    const { createdAt: expenseCreatedAtFilter, ...salesWhere } = where;

    const sales = await Sale.findAll({
        where: {
            ...salesWhere,
            approvalStatus: "approved",
            // Approved sales must remain visible in management reporting.
            // Exclude only explicitly voided sales; do not silently hide an
            // approved manual sale because its status value is unexpected.
            status: {
                [Op.ne]: "voided",
            },
        },

        include: [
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
                as: "RecordedBy",
                attributes: [
                    "id",
                    "fullname",
                ],
                required: false,
            },

            {
                model: Staff,
                as: "ServiceProvider",
                attributes: ["id", "position"],
                required: false,
                include: [
                    {
                        model: User,
                        attributes: [
                            "id",
                            "fullname",
                        ],
                        required: false,
                    },
                ],
            },

            // ------------------------------------------------
            // SALE ITEMS AND ASSIGNED STAFF
            // ------------------------------------------------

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
                        attributes: [
                            "id",
                            "position",
                        ],
                        required: false,

                        include: [
                            {
                                model: User,
                                attributes: [
                                    "id",
                                    "fullname",
                                ],
                                required: false,
                            },
                        ],
                    },
                ],
            },

            // ------------------------------------------------
            // APPROVED RETURNS
            // ------------------------------------------------

            {
                model: SalesReturn,

                // Explicit attributes prevent Sequelize from
                // selecting a nonexistent SalesReturns.SaleItemId.
                attributes: [
                    "id",
                    "SaleId",
                    "totalRefund",
                    "status",
                    "createdAt",
                ],

                required: false,

                where: {
                    status: "approved",
                },

                include: [
                    {
                        model: SalesReturnItem,
                        as: "ReturnItems",
                        required: false,
                    },
                ],
            },
        ],

        order: [
            ["transactionDate", "DESC"],
            ["createdAt", "DESC"],
        ],
    });

    // --------------------------------------------------------
    // 2. LOAD COMMISSIONS FOR THESE SALES
    // --------------------------------------------------------

    const saleIds = sales.map(
        (sale) => sale.id
    );

    const commissions = saleIds.length
        ? await Commission.findAll({
            where: {
                SaleId: {
                    [Op.in]: saleIds,
                },
            },

            attributes: [
                "id",
                "SaleId",
                "SaleItemId",
                "ServiceId",
                "StaffId",
                "commissionRate",
                "commissionAmount",
                "paidAmount",
                "status",
                "commissionDate",
                "paidAt",
            ],

            order: [
                ["commissionDate", "DESC"],
            ],
        })
        : [];

    // --------------------------------------------------------
    // 3. LOAD STAFF NAMES FOR COMMISSIONS
    // --------------------------------------------------------

    const staffIds = [
        ...new Set(
            commissions
                .map((commission) =>
                    Number(commission.StaffId)
                )
                .filter((id) => id > 0)
        ),
    ];

    const commissionStaff = staffIds.length
        ? await Staff.findAll({
            where: {
                id: {
                    [Op.in]: staffIds,
                },
            },

            attributes: [
                "id",
                "position",
            ],

            include: [
                {
                    model: User,
                    attributes: [
                        "id",
                        "fullname",
                    ],
                    required: false,
                },
            ],
        })
        : [];

    const staffById = new Map();

    for (const staff of commissionStaff) {
        staffById.set(
            String(staff.id),
            staff
        );
    }

    // --------------------------------------------------------
    // 4. GROUP COMMISSIONS BY SALE
    // --------------------------------------------------------

    const commissionsBySale = new Map();

    for (const commission of commissions) {
        const staff = staffById.get(
            String(commission.StaffId)
        );

        const commissionData = {
            ...commission.toJSON(),

            staffName: getStaffName(staff),

            staffPosition:
                staff?.position || "-",
        };

        const key = String(commission.SaleId);

        if (!commissionsBySale.has(key)) {
            commissionsBySale.set(key, []);
        }

        commissionsBySale
            .get(key)
            .push(commissionData);
    }

    // --------------------------------------------------------
    // 5. LOAD EXPENSES
    // --------------------------------------------------------

    // The existing Expense model does not have a confirmed
    // expenseDate field, so createdAt remains the date basis.

    const expenseWhere = expenseCreatedAtFilter
        ? { createdAt: expenseCreatedAtFilter }
        : {};

    const expenses = await Expense.findAll({
        where: expenseWhere,
    });

    // --------------------------------------------------------
    // 6. INITIALIZE REPORT TOTALS
    // --------------------------------------------------------

    let grossSales = 0;
    let totalReturns = 0;

    let serviceRevenue = 0;
    let productRevenue = 0;

    let staffShare = 0;
    let commissionPaid = 0;
    let commissionOutstanding = 0;
    let commissionOverpaid = 0;

    let productProfit = 0;
    let ownerServiceProfit = 0;

    let cashSales = 0;
    let transferSales = 0;
    let posSales = 0;
    let mixedSales = 0;

    let totalItemsSold = 0;

    let homeServiceRevenue = 0;
    let inSalonServiceRevenue = 0;

    const customers = new Set();

    // Staff commission summary.
    const staffCommissionSummary = new Map();

    // --------------------------------------------------------
    // 7. PROCESS EACH SALE
    // --------------------------------------------------------

    for (const sale of sales) {
        const saleAmount = Math.max(
            toNumber(sale.totalAmount),
            0
        );

        grossSales += saleAmount;

        if (sale.CustomerId != null) {
            customers.add(
                String(sale.CustomerId)
            );
        }

        // Payment method totals.
        switch (
            String(
                sale.paymentMethod || ""
            ).toLowerCase()
        ) {
            case "cash":
                cashSales += saleAmount;
                break;

            case "transfer":
                transferSales += saleAmount;
                break;

            case "pos":
                posSales += saleAmount;
                break;

            case "mixed":
                mixedSales += saleAmount;
                break;

            default:
                break;
        }

        // ----------------------------------------------------
        // RETURNS
        // ----------------------------------------------------

        const approvedReturns = returnsOf(sale);

        const returnItems = approvedReturns.flatMap(
            (record) =>
                record.ReturnItems || []
        );

        totalReturns += approvedReturns.reduce(
            (sum, record) =>
                sum +
                Math.max(
                    toNumber(record.totalRefund),
                    0
                ),
            0
        );

        // ----------------------------------------------------
        // SALE ITEMS
        // ----------------------------------------------------

        const rawStates = distributeReturns(
            saleItemsOf(sale),
            returnItems
        );

        const states = allocateDiscount(
            rawStates,
            sale.discount
        );

        let saleServiceRevenue = 0;

        for (const state of states) {
            totalItemsSold +=
                state.remainingQuantity;

            const type = itemType(state.item);

            if (type === "service") {
                serviceRevenue +=
                    state.remainingRevenue;

                saleServiceRevenue +=
                    state.remainingRevenue;

                const serviceType = String(
                    state.item.serviceType ||
                    state.item.Service?.serviceType ||
                    state.item.Service?.service_type ||
                    ""
                ).toLowerCase();

                if (
                    serviceType === "home_service"
                ) {
                    homeServiceRevenue +=
                        state.remainingRevenue;
                } else if (
                    serviceType === "in_salon"
                ) {
                    inSalonServiceRevenue +=
                        state.remainingRevenue;
                }

            } else if (type === "product") {
                productRevenue +=
                    state.remainingRevenue;

                // Prefer historical cost snapshot.
                // Use current Product cost only as fallback.
                const cost = Math.max(
                    toNumber(state.item.costPrice) ||
                    toNumber(
                        state.item.Product?.costPrice
                    ),
                    0
                );

                productProfit +=
                    state.remainingRevenue -
                    cost * state.remainingQuantity;
            }
        }

        // ----------------------------------------------------
        // COMMISSION CALCULATION
        // ----------------------------------------------------

        const commissionLines =
            commissionsBySale.get(
                String(sale.id)
            ) || [];

        let saleCommission = 0;

        const saleCommissionDetails = [];

        for (const commission of commissionLines) {
            let matching = [];

            // Exact sale item match.
            if (
                toNumber(commission.SaleItemId) > 0
            ) {
                matching = states.filter(
                    (state) =>
                        toNumber(state.item.id) ===
                        toNumber(commission.SaleItemId)
                );

            } else if (
                toNumber(commission.ServiceId) > 0
            ) {
                // Legacy fallback for commission records
                // without SaleItemId.
                matching = states.filter(
                    (state) =>
                        itemType(state.item) === "service" &&
                        toNumber(state.item.ServiceId) ===
                        toNumber(commission.ServiceId)
                );
            }

            const originalCommissionBase =
                matching.reduce(
                    (sum, state) =>
                        sum + state.subtotal,
                    0
                );

            const remainingCommissionBase =
                matching.reduce((sum, state) => {
                    const retainedRatio =
                        state.quantity > 0
                            ? state.remainingQuantity /
                              state.quantity
                            : 0;

                    return (
                        sum +
                        state.subtotal * retainedRatio
                    );
                }, 0);

            const originalCommission = Math.max(
                toNumber(
                    commission.commissionAmount
                ),
                0
            );

            // Stored commission is the source of truth.
            // Approved returns proportionally reduce it.
            // Sale discounts do not silently change the
            // original agreed commission.
            const earned =
                originalCommissionBase > 0
                    ? originalCommission *
                      (
                          remainingCommissionBase /
                          originalCommissionBase
                      )
                    : 0;

            const paid = Math.max(
                toNumber(commission.paidAmount),
                0
            );

            const outstanding = Math.max(
                earned - paid,
                0
            );

            const overpaid = Math.max(
                paid - earned,
                0
            );

            saleCommission += earned;

            commissionPaid += paid;
            commissionOutstanding += outstanding;
            commissionOverpaid += overpaid;

            const staff = staffById.get(
                String(commission.StaffId)
            );

            const staffName = getStaffName(staff);

            const commissionDetail = {
                id: commission.id,

                saleId: commission.SaleId,

                saleItemId:
                    commission.SaleItemId,

                serviceId:
                    commission.ServiceId,

                staffId:
                    commission.StaffId,

                staffName,

                staffPosition:
                    staff?.position || "-",

                commissionRate: roundMoney(
                    commission.commissionRate
                ),

                originalCommission: roundMoney(
                    originalCommission
                ),

                commissionAmount: roundMoney(
                    earned
                ),

                paidAmount: roundMoney(paid),

                outstandingAmount: roundMoney(
                    outstanding
                ),

                overpaidAmount: roundMoney(
                    overpaid
                ),

                status: commission.status,

                commissionDate:
                    commission.commissionDate,

                paidAt: commission.paidAt,
            };

            saleCommissionDetails.push(
                commissionDetail
            );

            // ------------------------------------------------
            // STAFF COMMISSION SUMMARY
            // ------------------------------------------------

            const staffKey = String(
                commission.StaffId || "unassigned"
            );

            if (
                !staffCommissionSummary.has(staffKey)
            ) {
                staffCommissionSummary.set(
                    staffKey,
                    {
                        staffId:
                            commission.StaffId,

                        staffName,

                        staffPosition:
                            staff?.position || "-",

                        commissionCount: 0,

                        commissionEarned: 0,

                        commissionPaid: 0,

                        commissionOutstanding: 0,

                        commissionOverpaid: 0,
                    }
                );
            }

            const summary =
                staffCommissionSummary.get(staffKey);

            summary.commissionCount += 1;

            summary.commissionEarned += earned;

            summary.commissionPaid += paid;

            summary.commissionOutstanding +=
                outstanding;

            summary.commissionOverpaid +=
                overpaid;
        }

        staffShare += saleCommission;

        ownerServiceProfit += Math.max(
            saleServiceRevenue - saleCommission,
            0
        );

        // ----------------------------------------------------
        // ATTACH COMMISSION DETAILS TO SALE
        // ----------------------------------------------------

        sale.managementCommissionDetails =
            saleCommissionDetails;

        sale.managementStaffCommission =
            roundMoney(saleCommission);
    }

    // --------------------------------------------------------
    // 8. EXPENSE TOTAL
    // --------------------------------------------------------

    const totalExpenses = expenses.reduce(
        (sum, expense) =>
            sum +
            Math.max(
                toNumber(expense.amount),
                0
            ),
        0
    );

    // --------------------------------------------------------
    // 9. NET SALES
    // --------------------------------------------------------

    const netSales =
        grossSales - totalReturns;

    // --------------------------------------------------------
    // 10. OWNER PROFIT
    // --------------------------------------------------------

    const ownerProfit =
        productProfit + ownerServiceProfit;

    // --------------------------------------------------------
    // 11. NET PROFIT
    // --------------------------------------------------------

    const netProfit =
        ownerProfit - totalExpenses;

    // --------------------------------------------------------
    // 12. AVERAGE SALE
    // --------------------------------------------------------

    const averageSale =
        sales.length > 0
            ? netSales / sales.length
            : 0;

    // --------------------------------------------------------
    // 13. FORMAT STAFF COMMISSION SUMMARY
    // --------------------------------------------------------

    const staffCommissions = [
        ...staffCommissionSummary.values(),
    ].map((staff) => ({
        ...staff,

        commissionEarned: roundMoney(
            staff.commissionEarned
        ),

        commissionPaid: roundMoney(
            staff.commissionPaid
        ),

        commissionOutstanding: roundMoney(
            staff.commissionOutstanding
        ),

        commissionOverpaid: roundMoney(
            staff.commissionOverpaid
        ),
    }));

    // --------------------------------------------------------
    // 14. FORMAT SALES RESPONSE
    // --------------------------------------------------------

    const manualSaleMetadata = await getManualSaleMetadata(sales);

    const formattedSales = sales.map((sale) => {
        const data = sale.toJSON();
        Object.assign(data, buildSaleDateMetadata(sale, manualSaleMetadata));

        // Individual sale item staff names.
        data.SaleItems = (
            data.SaleItems || []
        ).map((item) => {
            const assignedStaff =
                item.ServiceProvider || null;

            return {
                ...item,

                staffId:
                    item.ServiceProviderId ||
                    assignedStaff?.id ||
                    null,

                staffName:
                    getStaffName(assignedStaff),
            };
        });

        // Overall sale staff name.
        data.serviceProviderName =
            getStaffName(data.ServiceProvider);

        // Commission details per service/staff.
        data.Commissions =
            sale.managementCommissionDetails || [];

        data.staffCommission =
            sale.managementStaffCommission || 0;

        return data;
    });

    // --------------------------------------------------------
    // 15. RETURN MANAGEMENT REPORT
    // --------------------------------------------------------

    return {
        grossSales: roundMoney(grossSales),

        totalReturns: roundMoney(totalReturns),

        netSales: roundMoney(netSales),

        totalTransactions: sales.length,

        customersServed: customers.size,

        itemsSold: roundMoney(totalItemsSold),

        averageSale: roundMoney(averageSale),

        // Payment methods.
        cashSales: roundMoney(cashSales),

        transferSales: roundMoney(transferSales),

        posSales: roundMoney(posSales),

        mixedSales: roundMoney(mixedSales),

        // Revenue.
        serviceRevenue: roundMoney(serviceRevenue),

        productRevenue: roundMoney(productRevenue),

        // Service classification.
        homeServiceRevenue: roundMoney(
            homeServiceRevenue
        ),

        inSalonServiceRevenue: roundMoney(
            inSalonServiceRevenue
        ),

        // Staff commission totals.
        staffShare: roundMoney(staffShare),

        commissionPaid: roundMoney(
            commissionPaid
        ),

        commissionOutstanding: roundMoney(
            commissionOutstanding
        ),

        commissionOverpaid: roundMoney(
            commissionOverpaid
        ),

        // Staff commission breakdown.
        staffCommissions,

        // Owner profit.
        ownerServiceProfit: roundMoney(
            ownerServiceProfit
        ),

        ownerProfit: roundMoney(ownerProfit),

        // Expenses.
        totalExpenses: roundMoney(totalExpenses),

        // Net profit.
        netProfit: roundMoney(netProfit),

        // Product profit.
        productProfit: roundMoney(productProfit),

        // Detailed transactions.
        sales: formattedSales,
    };
};

module.exports = managementReportService;
