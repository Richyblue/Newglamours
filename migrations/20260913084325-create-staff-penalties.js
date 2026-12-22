"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("StaffPenalties", {
      id: {
        type: Sequelize.BIGINT,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },

      StaffId: {
        type: Sequelize.BIGINT,
        allowNull: false,
      },

      AttendanceId: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      StaffMovementId: {
        type: Sequelize.BIGINT,
        allowNull: true,
      },

      penaltyType: {
        type: Sequelize.ENUM(
          "late",
          "absent",
          "overtime",
          "movement_overstay",
          "early_clockout"
        ),
        allowNull: false,
      },

      penaltyRate: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 10,
      },

      baseAmount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },

      penaltyAmount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
      },

      status: {
        type: Sequelize.ENUM(
          "pending",
          "approved",
          "deducted",
          "waived"
        ),
        allowNull: false,
        defaultValue: "pending",
      },

      reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      penaltyDate: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },

      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },

      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("StaffPenalties");
  },
};