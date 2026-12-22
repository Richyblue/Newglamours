
const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Sale = require("../models/Sale");
const Service = require("../models/Service");
const Product = require("../models/Product");
const Staff = require("../models/Staff");

const SaleItem = sequelize.define("SaleItem", {
    id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true,
    },

    quantity: {
        type: DataTypes.INTEGER,
        defaultValue: 1,
    },

    price: {
        type: DataTypes.DECIMAL(12, 2),
    },

    subtotal: {
        type: DataTypes.DECIMAL(12, 2),
    },

    itemType: {
        type: DataTypes.ENUM("service", "product"),
    },

    ServiceProviderId: {
        type: DataTypes.BIGINT,
        allowNull: true,
    },

    costPrice: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true,
        defaultValue: null,
    },

    serviceType: {
        type: DataTypes.ENUM("in_salon", "home_service"),
        allowNull: true,
        defaultValue: null,
    },
});

// Sale associations
Sale.hasMany(SaleItem, {
    foreignKey: "SaleId",
    as: "SaleItems",
});

SaleItem.belongsTo(Sale, {
    foreignKey: "SaleId",
});

// Service associations
Service.hasMany(SaleItem, {
    foreignKey: "ServiceId",
});

SaleItem.belongsTo(Service, {
    foreignKey: "ServiceId",
});

// Product associations
Product.hasMany(SaleItem, {
    foreignKey: "ProductId",
});

SaleItem.belongsTo(Product, {
    foreignKey: "ProductId",
});

// Staff / Service Provider associations
SaleItem.belongsTo(Staff, {
    foreignKey: "ServiceProviderId",
    as: "ServiceProvider",
});

Staff.hasMany(SaleItem, {
    foreignKey: "ServiceProviderId",
    as: "AssignedSaleItems",
});

// Commission association
SaleItem.associate = (models) => {
    SaleItem.hasMany(models.Commission, {
        foreignKey: "SaleItemId",
        as: "Commissions",
    });
};

module.exports = SaleItem;
