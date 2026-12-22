const DataTypes = require("sequelize");
const sequelize = require("../config/db");

const Product = sequelize.define(
  "Product",
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    sku: {
      type: DataTypes.STRING,
      unique: true,
    },

    barcode: {
      type: DataTypes.STRING,
    },

    costPrice: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },

    sellingPrice: {
      type: DataTypes.DECIMAL(12, 2),
      defaultValue: 0,
    },

    quantity: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },

    // Defines how the product can be used
    productType: {
      type: DataTypes.ENUM("retail", "consumable", "both"),
      allowNull: false,
      defaultValue: "both",
    },

    reorderLevel: {
      type: DataTypes.INTEGER,
      defaultValue: 5,
    },

    image: {
      type: DataTypes.STRING,
    },

    status: {
      type: DataTypes.ENUM("active", "inactive"),
      defaultValue: "active",
    },
  },
  {
    paranoid: true,
  }
);

// ==========================================
// ASSOCIATIONS
// ==========================================
Product.associate = (models) => {
  Product.hasMany(models.ProductConsumptionItem, {
    foreignKey: "product_id",
    as: "ConsumptionItems",
  });
};

module.exports = Product;