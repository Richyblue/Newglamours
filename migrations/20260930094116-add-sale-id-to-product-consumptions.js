'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn(
      'product_consumptions',
      'sale_id',
      {
        type: Sequelize.BIGINT,
        allowNull: true,
      }
    )

    await queryInterface.addIndex(
      'product_consumptions',
      ['sale_id'],
      {
        name: 'idx_product_consumptions_sale_id',
      }
    )
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      'product_consumptions',
      'idx_product_consumptions_sale_id'
    )

    await queryInterface.removeColumn(
      'product_consumptions',
      'sale_id'
    )
  },
}