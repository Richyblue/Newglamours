/**
 * Persist the effective transaction date on official POS sales.
 *
 * Manual-sale approval already passes the historical date to Sale.create(),
 * but the Sale model/schema must both declare the column for Sequelize to
 * persist it and for report date filters to query it.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("Sales");

    if (!columns.transactionDate) {
      await queryInterface.addColumn("Sales", "transactionDate", {
        type: Sequelize.DATEONLY,
        allowNull: true,
      });
    }

    // Restore the original historical date for manual sales that were already
    // approved before this column existed. GlamourPOS links the official sale
    // through ManualSales.SaleId (unlike Princess Salon's sourceManualSaleId).
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((table) =>
      String(typeof table === "string" ? table : (table.tableName || table.TABLE_NAME || Object.values(table)[0])).toLowerCase()
    );

    if (tableNames.includes("manual_sales")) {
      const manualSaleColumns = await queryInterface.describeTable("manual_sales");
      if (manualSaleColumns.SaleId && manualSaleColumns.transactionDate) {
        await queryInterface.sequelize.query(
          "UPDATE `Sales` AS s INNER JOIN `manual_sales` AS ms ON ms.`SaleId` = s.`id` SET s.`transactionDate` = ms.`transactionDate` WHERE ms.`transactionDate` IS NOT NULL"
        );
      }
    }

    // Preserve all other existing POS records by assigning their recorded
    // calendar date before enforcing the column's non-null invariant.
    await queryInterface.sequelize.query(
      "UPDATE `Sales` SET `transactionDate` = DATE(`createdAt`) WHERE `transactionDate` IS NULL"
    );

    await queryInterface.changeColumn("Sales", "transactionDate", {
      type: Sequelize.DATEONLY,
      allowNull: false,
      defaultValue: Sequelize.NOW,
    });
  },

  async down() {
    // Intentionally non-destructive: do not drop historical transaction dates.
  },
};
