"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Products", "productType", {
      type: Sequelize.ENUM("retail", "consumable", "both"),
      allowNull: false,
      defaultValue: "both",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("Products", "productType");

    await queryInterface.sequelize.query(
      "DROP TYPE IF EXISTS `enum_Products_productType`;"
    );
  },
};