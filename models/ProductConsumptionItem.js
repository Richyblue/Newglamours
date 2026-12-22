const DataTypes = require('sequelize')
const sequelize = require('../config/db')

const ProductConsumptionItem = sequelize.define(
  'ProductConsumptionItem',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    consumption_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    product_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    quantity: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    unit_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    total_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },
  },
  {
    tableName: 'product_consumption_items',
    timestamps: true,
  },
)

ProductConsumptionItem.associate = (models) => {
  ProductConsumptionItem.belongsTo(
    models.ProductConsumption,
    {
      foreignKey: 'consumption_id',
      as: 'Consumption',
    },
  )

  ProductConsumptionItem.belongsTo(
    models.Product,
    {
      foreignKey: 'product_id',
      as: 'Product',
    },
  )
}

module.exports = ProductConsumptionItem