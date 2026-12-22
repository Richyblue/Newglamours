const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Sale = require("../models/Sale");
const Customer = require("../models/Customer");
const User = require("../models/User");
const SalesReturnItem = require("../models/SalesReturnItem");

const SalesReturn = sequelize.define("SalesReturn", {

    id:{
        type:DataTypes.BIGINT,
        autoIncrement:true,
        primaryKey:true
    },

    returnNumber:{
        type:DataTypes.STRING,
        unique:true
    },

    refundType:{
        type:DataTypes.ENUM(
            "refund",
            "exchange",
            "credit_note"
        ),
        defaultValue:"refund"
    },

    reason:{
        type:DataTypes.STRING
    },

    remarks:{
        type:DataTypes.TEXT
    },

    totalRefund:{
        type:DataTypes.DECIMAL(12,2),
        defaultValue:0
    },

   
    

    status:{
        type:DataTypes.ENUM(
            "pending",
            "approved",
            "rejected"
        ),
        defaultValue:"approved"
    }

});

Sale.hasMany(SalesReturn);
SalesReturn.belongsTo(Sale);

Customer.hasMany(SalesReturn);
SalesReturn.belongsTo(Customer);

User.hasMany(SalesReturn,{
    foreignKey:"ProcessedById"
});

SalesReturn.belongsTo(User,{
    foreignKey:"ProcessedById",
    as:"ProcessedBy"
});

// ADD THESE
SalesReturn.hasMany(SalesReturnItem,{
    foreignKey:"SalesReturnId",
    as:"ReturnItems"
});

SalesReturnItem.belongsTo(SalesReturn,{
    foreignKey:"SalesReturnId"
});

module.exports = SalesReturn;
