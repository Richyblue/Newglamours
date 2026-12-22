
const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const ManualSale = sequelize.define(
  "ManualSale",
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    // Date the sale actually took place.
    transactionDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },

    // Original submitted POS data, retained for approval.
    saleData: {
      type: DataTypes.JSON,
      allowNull: false,
    },

    status: {
      type: DataTypes.ENUM(
        "pending",
        "processing",
        "approved",
        "rejected"
      ),
      allowNull: false,
      defaultValue: "pending",
    },

    submittedById: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    approvedById: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    rejectedById: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    approvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    rejectedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    processingStartedAt: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    rejectionReason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    // Links the approved submission to its official POS sale.
    SaleId: {
      type: DataTypes.BIGINT,
      allowNull: true,
      unique: true,
    },
  },
  {
    tableName: "manual_sales",
    timestamps: true,
    indexes: [
      {
        fields: ["status"],
      },
      {
        fields: ["transactionDate"],
      },
      {
        fields: ["submittedById"],
      },
    ],
  }
);

ManualSale.associate = (models) => {
  ManualSale.belongsTo(models.User, {
    foreignKey: "submittedById",
    as: "SubmittedBy",
  });

  ManualSale.belongsTo(models.User, {
    foreignKey: "approvedById",
    as: "ApprovedBy",
  });

  ManualSale.belongsTo(models.User, {
    foreignKey: "rejectedById",
    as: "RejectedBy",
  });

  ManualSale.belongsTo(models.Sale, {
    foreignKey: "SaleId",
    as: "Sale",
  });
};

module.exports = ManualSale;
