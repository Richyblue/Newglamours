const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Staff = require("./Staff");
const User = require("./User");
const Customer = require("./Customer");
const Sale = require("./Sale");

const StaffTip = sequelize.define(
  "StaffTip",
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    staffId: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    customerId: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    saleId: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },

    paymentMethod: {
      type: DataTypes.ENUM(
        "cash",
        "pos",
        "transfer"
      ),
      allowNull: false,
      defaultValue: "cash",
    },

    note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM(
        "recorded",
        "paid",
        "voided"
      ),
      allowNull: false,
      defaultValue: "recorded",
    },

    recordedById: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    paidById: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    paidAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    voidedById: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    voidedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    voidReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: "staff_tips",
    timestamps: true,
  }
);

// Staff
Staff.hasMany(StaffTip, {
  foreignKey: "staffId",
  as: "tips",
});

StaffTip.belongsTo(Staff, {
  foreignKey: "staffId",
  as: "Staff",
});

// Customer
Customer.hasMany(StaffTip, {
  foreignKey: "customerId",
  as: "tips",
});

StaffTip.belongsTo(Customer, {
  foreignKey: "customerId",
  as: "Customer",
});

// Sale - optional
Sale.hasMany(StaffTip, {
  foreignKey: "saleId",
  as: "tips",
});

StaffTip.belongsTo(Sale, {
  foreignKey: "saleId",
  as: "Sale",
});

// User who recorded the tip
User.hasMany(StaffTip, {
  foreignKey: "recordedById",
  as: "RecordedTips",
});

StaffTip.belongsTo(User, {
  foreignKey: "recordedById",
  as: "RecordedBy",
});

// User who paid the tip
User.hasMany(StaffTip, {
  foreignKey: "paidById",
  as: "PaidTips",
});

StaffTip.belongsTo(User, {
  foreignKey: "paidById",
  as: "PaidBy",
});

// User who voided the tip
User.hasMany(StaffTip, {
  foreignKey: "voidedById",
  as: "VoidedTips",
});

StaffTip.belongsTo(User, {
  foreignKey: "voidedById",
  as: "VoidedBy",
});

module.exports = StaffTip;