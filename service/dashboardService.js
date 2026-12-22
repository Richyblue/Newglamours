const { Op, fn, col, literal } = require("sequelize");

const Sale = require("../models/Sale");
const Expense = require("../models/Expense");
const Commission = require("../models/Commission");
const Product = require("../models/Product");
const Customer = require("../models/Customer");
const Staff = require("../models/Staff");
const SaleItem = require("../models/saleItem");
const User = require("../models/User");

const managementReportService = require("./managementReportService");
const { buildSalesDateConditions, getLocalDateString } = require("../utils/salesDateFilter");

const dashboardService = async () => {

    const today = new Date();

    const startOfDay = new Date();

    startOfDay.setHours(0,0,0,0);

    const endOfDay = new Date();

    endOfDay.setHours(23,59,59,999);

    const startOfMonth = new Date(
        today.getFullYear(),
        today.getMonth(),
        1
    );

    /*
    ==========================
    GET FINANCIAL REPORT
    ==========================
    */

    const report = await managementReportService({
        approvalStatus:"approved"
    });

    /*
    ==========================
    TODAY KPIs
    ==========================
    */

    const todaySales = await Sale.sum("totalAmount",{
        where:{
            approvalStatus:"approved",
            [Op.and]: buildSalesDateConditions({
                startDate: getLocalDateString(startOfDay),
                endDate: getLocalDateString(endOfDay)
            })
        }
    });

    const todayTransactions = await Sale.count({
        where:{
            approvalStatus:"approved",
            [Op.and]: buildSalesDateConditions({
                startDate: getLocalDateString(startOfDay),
                endDate: getLocalDateString(endOfDay)
            })
        }
    });

    const todayCustomers = await Sale.count({
        distinct:true,
        col:"CustomerId",
        where:{
            approvalStatus:"approved",
            [Op.and]: buildSalesDateConditions({
                startDate: getLocalDateString(startOfDay),
                endDate: getLocalDateString(endOfDay)
            })
        }
    });

    const todayExpenses = await Expense.sum("amount",{
        where:{
            createdAt:{
                [Op.between]:[
                    startOfDay,
                    endOfDay
                ]
            }
        }
    });

    const todayCommission = await Commission.sum("commissionAmount", {
        where: {
            commissionDate: {
                [Op.between]: [
                    getLocalDateString(startOfDay),
                    getLocalDateString(endOfDay)
                ]
            }
        }
    });

    /*
    ==========================
    MONTH
    ==========================
    */

    const monthSales = await Sale.sum("totalAmount",{
        where:{
            approvalStatus:"approved",
            [Op.and]: buildSalesDateConditions({
                startDate: getLocalDateString(startOfMonth),
                endDate: getLocalDateString(today)
            })
        }
    });

    const monthExpenses = await Expense.sum("amount",{
        where:{
            createdAt:{
                [Op.gte]:startOfMonth
            }
        }
    });

    const monthCommission = await Commission.sum("commissionAmount", {
        where: {
            commissionDate: {
                [Op.between]: [
                    getLocalDateString(startOfMonth),
                    getLocalDateString(today)
                ]
            }
        }
    });

    /*
    ==========================
    COUNTS
    ==========================
    */

    const totalProducts = await Product.count();

    const totalCustomers = await Customer.count();

    const totalStaff = await Staff.count();

    /*
    ==========================
    INVENTORY VALUE
    ==========================
    */

    const products = await Product.findAll();

    const inventoryValue = products.reduce(
        (sum,p)=>

            sum +
            Number(p.quantity) *
            Number(p.costPrice),

        0
    );

    /*
    ==========================
    STOCK
    ==========================
    */

    const lowStockProducts = await Product.count({
        where:{
            quantity:{
                [Op.lte]:literal("reorderLevel")
            }
        }
    });

    const outOfStockProducts = await Product.count({
        where:{
            quantity:0
        }
    });

    /*
    ==========================
    PENDING COMMISSION
    ==========================
    */

    const pendingCommission = await Commission.sum("commissionAmount",{
        where:{
            status:"pending"
        }
    });

    /*
    ==========================
    TOP PRODUCTS
    ==========================
    */

    // Aggregate first, then fetch product details separately. This avoids
    // ONLY_FULL_GROUP_BY errors caused by joining non-grouped Product columns.
    const topProductTotals = await SaleItem.findAll({
        attributes: [
            "ProductId",
            [fn("SUM", col("SaleItem.quantity")), "totalSold"]
        ],
        group: ["ProductId"],
        order: [[literal("totalSold"), "DESC"]],
        limit: 5,
        raw: true
    });

    const topProductIds = topProductTotals
        .map(item => item.ProductId)
        .filter(Boolean);

    const topProductDetails = topProductIds.length
        ? await Product.findAll({ where: { id: { [Op.in]: topProductIds } }, attributes: ["id", "name"] })
        : [];

    const productMap = new Map(topProductDetails.map(product => [String(product.id), product]));
    const topProducts = topProductTotals.map(item => ({
        ProductId: item.ProductId,
        totalSold: Number(item.totalSold || 0),
        Product: productMap.get(String(item.ProductId)) || null
    }));

    /*
    ==========================
    TOP STAFF
    ==========================
    */

    
    /*
    ==========================
    TOP STAFF
    ==========================
    */

    // Step 1: Aggregate commissions without joining Staff or User
    const topStaffCommission = await Commission.findAll({
        where: {
            status: "pending",
        },

        attributes: [
            "StaffId",
            [fn("SUM", col("commissionAmount")), "totalCommission"]
        ],

        group: ["StaffId"],

        order: [
            [literal("totalCommission"), "DESC"]
        ],

        limit: 5,

        raw: true
    });

    // Step 2: Extract staff IDs
    const topStaffIds = topStaffCommission
        .map(item => item.StaffId)
        .filter(Boolean);

    // Step 3: Fetch staff details separately
    const staffDetails = topStaffIds.length
        ? await Staff.findAll({
            where: {
                id: {
                    [Op.in]: topStaffIds
                }
            },
            include: [
                {
                    model: User,
                    attributes: ["fullname"]
                }
            ]
        })
        : [];

    // Step 4: Combine aggregate results with staff details
    const staffMap = new Map(
        staffDetails.map(staff => [
            String(staff.id),
            staff
        ])
    );

    const topStaff = topStaffCommission.map(item => ({
        StaffId: item.StaffId,
        totalCommission: Number(item.totalCommission || 0),
        Staff: staffMap.get(String(item.StaffId)) || null
    }));

    /*
    ==========================
    LAST 7 DAYS
    ==========================
    */

    const sevenDaysSales=[];

    for(let i=6;i>=0;i--){

        const day=new Date();

        day.setDate(day.getDate()-i);

        const start=new Date(day);

        start.setHours(0,0,0,0);

        const end=new Date(day);

        end.setHours(23,59,59,999);

        const total=await Sale.sum("totalAmount",{

            where:{

                approvalStatus:"approved",

                [Op.and]: buildSalesDateConditions({
                    startDate: getLocalDateString(start),
                    endDate: getLocalDateString(end)
                })

            }

        });

        sevenDaysSales.push({

            date:start.toISOString().split("T")[0],

            sales:total||0

        });

    }

    return {

        ...report,

        todaySales:todaySales||0,

        todayProfit:
            (todaySales||0)-
            (todayExpenses||0)-
            (todayCommission||0),

        todayTransactions,

        todayCustomers,

        todayExpenses:todayExpenses||0,

        todayCommission:todayCommission||0,

        monthSales:monthSales||0,

        monthProfit:
            (monthSales||0)-
            (monthExpenses||0)-
            (monthCommission||0),

        monthExpenses:monthExpenses||0,

        monthCommission:monthCommission||0,

        totalProducts,

        totalCustomers,

        totalStaff,

        inventoryValue,

        lowStockProducts,

        outOfStockProducts,

        pendingCommission:pendingCommission||0,

        totalAlerts:
            lowStockProducts+
            outOfStockProducts,

        topProducts,

        topStaff,

        sevenDaysSales

    };

};

module.exports = dashboardService;