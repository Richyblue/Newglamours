"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Rename existing commission columns
    await queryInterface.renameColumn(
      "service_commissions",
      "staff_percentage",
      "in_salon_staff_percentage"
    );

    await queryInterface.renameColumn(
      "service_commissions",
      "owner_percentage",
      "in_salon_owner_percentage"
    );

    // Add home service commission columns
    await queryInterface.addColumn(
      "service_commissions",
      "home_service_staff_percentage",
      {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 50.0,
      }
    );

    await queryInterface.addColumn(
      "service_commissions",
      "home_service_owner_percentage",
      {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
        defaultValue: 50.0,
      }
    );
  },

  async down(queryInterface) {
    // Remove home service columns
    await queryInterface.removeColumn(
      "service_commissions",
      "home_service_owner_percentage"
    );

    await queryInterface.removeColumn(
      "service_commissions",
      "home_service_staff_percentage"
    );

    // Restore original column names
    await queryInterface.renameColumn(
      "service_commissions",
      "in_salon_owner_percentage",
      "owner_percentage"
    );

    await queryInterface.renameColumn(
      "service_commissions",
      "in_salon_staff_percentage",
      "staff_percentage"
    );
  },
};