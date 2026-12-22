const DataTypes = require('sequelize')
const sequelize = require('../config/db')

const InventoryMovement = sequelize.define(
  'InventoryMovement',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    product_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    movement_type: {
      type: DataTypes.ENUM(
        'purchase',
        'sale',
        'staff_usage',
        'adjustment',
        'damage',
        'expired',
        'return',
        'transfer_in',
        'transfer_out',
      ),
      allowNull: false,
    },

    quantity: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    quantity_before: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    quantity_after: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    },

    unit_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },

    total_cost: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },

    reference_type: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },

    reference_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    staff_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    performed_by: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    reason: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },

    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    movement_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: 'inventory_movements',
    timestamps: true,
  },
)

InventoryMovement.associate = (models) => {
  InventoryMovement.belongsTo(models.Product, {
    foreignKey: 'product_id',
    as: 'Product',
  })

  InventoryMovement.belongsTo(models.Staff, {
    foreignKey: 'staff_id',
    as: 'Staff',
  })

  InventoryMovement.belongsTo(models.User, {
    foreignKey: 'performed_by',
    as: 'PerformedBy',
  })
}

module.exports = InventoryMovement