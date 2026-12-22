'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {

    // ============================================================
    // 1. MAKE SURE SaleItemId EXISTS
    // ============================================================

    const [saleItemColumn] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
        LIMIT 1;
      `)

    if (saleItemColumn.length === 0) {
      await queryInterface.addColumn(
        'Commissions',
        'SaleItemId',
        {
          type: Sequelize.BIGINT,
          allowNull: true,
        }
      )
    }

    // ============================================================
    // 2. MAKE SURE paidAmount EXISTS
    // ============================================================

    const [paidAmountColumn] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'paidAmount'
        LIMIT 1;
      `)

    if (paidAmountColumn.length === 0) {
      await queryInterface.addColumn(
        'Commissions',
        'paidAmount',
        {
          type: Sequelize.DECIMAL(12, 2),
          allowNull: true,
          defaultValue: null,
        }
      )
    }

    // ============================================================
    // 3. MAKE SURE TABLES USE INNODB
    // ============================================================

    await queryInterface.sequelize.query(`
      ALTER TABLE \`Commissions\`
      ENGINE=InnoDB;
    `)

    await queryInterface.sequelize.query(`
      ALTER TABLE \`SaleItems\`
      ENGINE=InnoDB;
    `)

    // ============================================================
    // 4. GET EXACT TYPE OF SaleItems.id
    // ============================================================

    const [saleItemIdType] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_TYPE
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'SaleItems'
          AND COLUMN_NAME = 'id'
        LIMIT 1;
      `)

    if (saleItemIdType.length === 0) {
      throw new Error(
        'SaleItems.id could not be found.'
      )
    }

    const exactSaleItemIdType =
      saleItemIdType[0].COLUMN_TYPE

    // ============================================================
    // 5. MAKE COMMISSIONS.SaleItemId MATCH SaleItems.id
    // ============================================================

    await queryInterface.sequelize.query(`
      ALTER TABLE \`Commissions\`
      MODIFY COLUMN \`SaleItemId\`
      ${exactSaleItemIdType}
      NULL;
    `)

    // ============================================================
    // 6. CHECK WHETHER FOREIGN KEY ALREADY EXISTS
    // ============================================================

    const [existingForeignKey] =
      await queryInterface.sequelize.query(`
        SELECT CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
          AND REFERENCED_TABLE_NAME = 'SaleItems'
          AND REFERENCED_COLUMN_NAME = 'id'
        LIMIT 1;
      `)

    // ============================================================
    // 7. CREATE FOREIGN KEY
    // ============================================================

    if (existingForeignKey.length === 0) {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`Commissions\`
        ADD CONSTRAINT \`fk_commissions_sale_item\`
        FOREIGN KEY (\`SaleItemId\`)
        REFERENCES \`SaleItems\`(\`id\`)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
      `)
    }
  },

  async down(queryInterface) {

    // ============================================================
    // 1. FIND FOREIGN KEY
    // ============================================================

    const [foreignKeys] =
      await queryInterface.sequelize.query(`
        SELECT CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
          AND REFERENCED_TABLE_NAME = 'SaleItems'
          AND REFERENCED_COLUMN_NAME = 'id'
        LIMIT 1;
      `)

    // ============================================================
    // 2. REMOVE FOREIGN KEY
    // ============================================================

    if (foreignKeys.length > 0) {
      await queryInterface.sequelize.query(`
        ALTER TABLE \`Commissions\`
        DROP FOREIGN KEY
        \`${foreignKeys[0].CONSTRAINT_NAME}\`;
      `)
    }

    // ============================================================
    // 3. REMOVE SaleItemId
    // ============================================================

    const [saleItemColumn] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
        LIMIT 1;
      `)

    if (saleItemColumn.length > 0) {
      await queryInterface.removeColumn(
        'Commissions',
        'SaleItemId'
      )
    }

    // ============================================================
    // 4. REMOVE paidAmount
    // ============================================================

    const [paidAmountColumn] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'paidAmount'
        LIMIT 1;
      `)

    if (paidAmountColumn.length > 0) {
      await queryInterface.removeColumn(
        'Commissions',
        'paidAmount'
      )
    }
  }
}