const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const FaceVerificationToken = sequelize.define('FaceVerificationToken', {
  id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  staffId: { type: DataTypes.BIGINT, allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
  qrCodeHash: { type: DataTypes.CHAR(64), allowNull: false },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  usedAt: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'FaceVerificationTokens', indexes: [{ fields: ['staffId', 'expiresAt'] }] });

module.exports = FaceVerificationToken;
