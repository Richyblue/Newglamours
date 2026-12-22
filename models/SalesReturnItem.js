const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Product = require("./Product");
const Service = require("./Service");

const SalesReturnItem = sequelize.define("SalesReturnItem", {

    id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true
    },

    itemType: {
        type: DataTypes.ENUM(
            "product",
            "service"
        )
    },

    quantity: {
        type: DataTypes.INTEGER,
        defaultValue: 1
    },
    SaleItemId: {
        type: DataTypes.BIGINT.UNSIGNED, // MUST match SaleItem.id's actual SQL type.
        allowNull: true,
        defaultValue: null,
    },

    price: {
        type: DataTypes.DECIMAL(12,2)
    },

    subtotal: {
        type: DataTypes.DECIMAL(12,2)
    }

});

Product.hasMany(SalesReturnItem,{
    foreignKey:"ProductId"
});

SalesReturnItem.belongsTo(Product,{
    foreignKey:"ProductId"
});

Service.hasMany(SalesReturnItem,{
    foreignKey:"ServiceId"
});

SalesReturnItem.belongsTo(Service,{
    foreignKey:"ServiceId"
});

module.exports = SalesReturnItem;
