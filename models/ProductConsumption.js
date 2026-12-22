const DataTypes = require('sequelize')
const sequelize = require('../config/db')

const ProductConsumption = sequelize.define(
  'ProductConsumption',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },

    reference_number: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
    },

    staff_id: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },

    // Linked after the consumption is billed through POS
    sale_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
    },

    reason: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },

    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },

    requested_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },

    approved_by: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    approved_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    rejected_by: {
      type: DataTypes.BIGINT,
      allowNull: true,
    },

    rejected_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    tableName: 'product_consumptions',
    timestamps: true,
  },
)

ProductConsumption.associate = (models) => {
  ProductConsumption.belongsTo(models.Staff, {
    foreignKey: 'staff_id',
    as: 'Staff',
  })

  ProductConsumption.belongsTo(models.User, {
    foreignKey: 'approved_by',
    as: 'ApprovedBy',
  })

  ProductConsumption.belongsTo(models.User, {
    foreignKey: 'rejected_by',
    as: 'RejectedBy',
  })

  ProductConsumption.belongsTo(models.Sale, {
    foreignKey: 'sale_id',
    as: 'Sale',
  })

  ProductConsumption.hasMany(models.ProductConsumptionItem, {
    foreignKey: 'consumption_id',
    as: 'Items',
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
}

module.exports = ProductConsumption