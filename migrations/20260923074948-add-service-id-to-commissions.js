"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      "Commissions",
      "ServiceId",
      {
        type: Sequelize.BIGINT,
        allowNull: true,
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(
      "Commissions",
      "ServiceId"
    );
  },
};