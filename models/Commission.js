const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Staff = require("../models/Staff");
const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");

const Commission = sequelize.define("Commission", {

    id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true
    },

    commissionRate: {
        type: DataTypes.DECIMAL(5, 2)
    },

    commissionAmount: {
        type: DataTypes.DECIMAL(12, 2)
    },

    commissionDate: {
        type: DataTypes.DATEONLY
    },

    StaffId: {
        type: DataTypes.BIGINT,
        allowNull: true
    },

    SaleId: {
        type: DataTypes.BIGINT,
        allowNull: true
    },

    ServiceId: {
        type: DataTypes.BIGINT,
        allowNull: true
    },

    SaleItemId: {
        type: DataTypes.BIGINT,
        allowNull: true
    },

    paidAmount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true
    },

    status: {
        type: DataTypes.ENUM(
            "pending",
            "paid"
        ),
        defaultValue: "pending"
    },

    paidAt: {
        type: DataTypes.DATE
    }
});


/*
|--------------------------------------------------------------------------
| STAFF
|--------------------------------------------------------------------------
*/

Staff.hasMany(Commission, {
    foreignKey: "StaffId"
});

Commission.belongsTo(Staff, {
    foreignKey: "StaffId"
});


/*
|--------------------------------------------------------------------------
| SALE
|--------------------------------------------------------------------------
*/

Sale.hasMany(Commission, {
    foreignKey: "SaleId"
});

Commission.belongsTo(Sale, {
    foreignKey: "SaleId"
});


/*
|--------------------------------------------------------------------------
| SALE ITEM
|--------------------------------------------------------------------------
*/

SaleItem.hasMany(Commission, {
    foreignKey: "SaleItemId",
    as: "Commissions"
});

Commission.belongsTo(SaleItem, {
    foreignKey: "SaleItemId",
    as: "SaleItem"
});


module.exports = Commission;