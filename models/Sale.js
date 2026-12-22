const DataTypes=require("sequelize");
const sequelize=require("../config/db");
const Customer = require("../models/Customer");
const User =require("../models/User");
const staff =require("../models/Staff");
const Staff = require("../models/Staff");

const Sale = sequelize.define("Sale", {

    id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true
    },

    // Actual date the transaction took place. For historical/manual sales this
    // is the submitted transaction date; regular POS sales use the sale date.
    transactionDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },

    totalAmount: {
        type: DataTypes.DECIMAL(12,2),
        defaultValue: 0
    },
    saleType: {
        type: DataTypes.ENUM(
            "service",
            "product",
            "mixed"
        ),
        defaultValue: "service"
    },

    receiptNumber: {
        type: DataTypes.STRING,
        unique: true
    },

    approvalStatus: {
        type: DataTypes.ENUM(
            "pending",
            "approved",
            "declined"
        ),
        defaultValue: "pending"
    },

    subtotal: {
        type: DataTypes.DECIMAL(12,2),
        defaultValue: 0
      },
      
      discount: {
        type: DataTypes.DECIMAL(12,2),
        defaultValue: 0
      },
      
      paymentMethod: {
        type: DataTypes.ENUM(
          "cash",
          "transfer",
          "pos",
          "mixed"
        ),
        defaultValue: "cash"
      },

      
      
      pointsUsed: {
        type: DataTypes.INTEGER,
        defaultValue: 0
      },
    status: {
        type: DataTypes.ENUM(
            "completed",
            "refunded",
            "voided"
        ),
        defaultValue: "completed"
    },
ServiceProviderId: {
  type: DataTypes.BIGINT,
},

StandTag: {
  type: DataTypes.STRING,
},

CardNumber: {
  type: DataTypes.STRING,
},
});

Customer.hasMany(Sale);
Sale.belongsTo(Customer);

User.hasMany(Sale, {
  foreignKey: "RecordedById",
  as: "RecordedSales"
});

Sale.belongsTo(User, {
  foreignKey: "RecordedById",
  as: "RecordedBy"
});

Staff.hasMany(Sale, {
  foreignKey: "ServiceProviderId",
  as: "ServiceSales",
});

Sale.belongsTo(Staff, {
  foreignKey: "ServiceProviderId",
  as: "ServiceProvider",
});
module.exports=Sale;
