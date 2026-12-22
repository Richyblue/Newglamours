'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Services', 'serviceType', {
      type: Sequelize.ENUM('in_salon', 'home_service'),
      allowNull: false,
      defaultValue: 'in_salon',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Services', 'serviceType');

    // Remove the ENUM type if your MySQL setup created one.
    // MySQL generally handles ENUM as part of the column definition.
  },
};