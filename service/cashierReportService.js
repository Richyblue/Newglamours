const { Op } = require("sequelize");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");
const Product = require("../models/Product");
const Service = require("../models/Service");
const Customer = require("../models/Customer");
const Staff = require("../models/Staff");
const User = require("../models/User");
const SalesReturn = require("../models/SalesReturn");
const { getManualSaleMetadata, buildSaleDateMetadata } = require("../utils/manualSaleMetadata");

const cashierReportService = async (where = {}) => {

    const { createdAt: returnCreatedAtFilter, ...salesWhere } = where;

    const sales = await Sale.findAll({

        where: salesWhere,
    
        include: [
    
            {
                model: Customer,
                attributes: [
                    "id",
                    "fullname",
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
                required: false,
                include: [
                    {
                        model: User,
                        attributes: [
                            "id",
                            "fullname",
                        ],
                    },
                ],
            },
    
            {
                model: SaleItem,
                as: "SaleItems",
    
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
    
                required: false,
            },
    
        ],
    
        order: [["createdAt", "DESC"]],
    
    });
    const manualSaleMetadata = await getManualSaleMetadata(sales);
    sales.forEach((sale) => {
        const metadata = buildSaleDateMetadata(sale, manualSaleMetadata);
        Object.entries(metadata).forEach(([key, value]) => sale.setDataValue(key, value));
    });

    /*
    RETURNS
    */

 

    let grossSales = 0;

    let totalReturns = 0;

    let netSales = 0;

    let totalServiceSales = 0;

    let cashSales = 0;

    let transferSales = 0;

    let posSales = 0;

    let mixedSales = 0;

    let totalItemsSold = 0;

    const customers = new Set();

       /*
RETURNS
*/

const returnWhere = {
    status: "approved",
};

if (returnCreatedAtFilter) {
    returnWhere.createdAt = returnCreatedAtFilter;
}

const returns = await SalesReturn.findAll({

    where: returnWhere,

    include: [
        {
            model: Sale,

            where: where.RecordedById
                ? { RecordedById: where.RecordedById }
                : {},

            attributes: [],
        },
    ],
});

// Don't redeclare it
totalReturns = returns.reduce(
    (sum, item) => sum + Number(item.totalRefund || 0),
    0
);

    sales.forEach((sale) => {

        const amount = Number(sale.totalAmount || 0);

        grossSales += amount;

        if (sale.CustomerId) {

            customers.add(sale.CustomerId);

        }

        switch (sale.paymentMethod) {

            case "cash":
                cashSales += amount;
                break;

            case "transfer":
                transferSales += amount;
                break;

            case "pos":
                posSales += amount;
                break;

            case "mixed":
                mixedSales += amount;
                break;

        }

        (sale.SaleItems || []).forEach((item) => {

            totalItemsSold += Number(item.quantity || 0);

            if (item.itemType === "service") {

                totalServiceSales += Number(item.subtotal || 0);

            }

        });

    });

    totalReturns = returns.reduce(

        (sum, item) => sum + Number(item.totalRefund || 0),

        0

    );

    netSales = grossSales - totalReturns;

    const averageSale =

        sales.length > 0

            ? netSales / sales.length

            : 0;

            return {

                grossSales,
            
                totalReturns,
            
                netSales,
            
                totalTransactions: sales.length,
            
                customersServed: customers.size,
            
                itemsSold: totalItemsSold,
            
                averageSale: Number(
                    averageSale.toFixed(2)
                ),
            
                cashSales,
            
                transferSales,
            
                posSales,
            
                mixedSales,
            
                totalServiceSales,
            
                sales: sales || [],
            
            };
};

module.exports = cashierReportService;