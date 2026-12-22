"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {

    /*
    =====================================================
    MAKE SURE BOTH TABLES USE INNODB
    =====================================================
    */

    await queryInterface.sequelize.query(`
      ALTER TABLE \`Commissions\`
      ENGINE=InnoDB;
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE \`SaleItems\`
      ENGINE=InnoDB;
    `);


    /*
    =====================================================
    CHECK SALEITEMID COLUMN
    =====================================================
    */

    const [saleItemColumn] =
      await queryInterface.sequelize.query(`
        SELECT
          COLUMN_NAME,
          COLUMN_TYPE
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
        LIMIT 1;
      `);


    /*
    =====================================================
    CREATE COLUMN IF IT DOES NOT EXIST
    =====================================================
    */

    if (saleItemColumn.length === 0) {

      const [saleItemId] =
        await queryInterface.sequelize.query(`
          SELECT COLUMN_TYPE
          FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'SaleItems'
            AND COLUMN_NAME = 'id'
          LIMIT 1;
        `);


      if (saleItemId.length === 0) {
        throw new Error(
          "SaleItems.id could not be found."
        );
      }


      await queryInterface.addColumn(
        "Commissions",
        "SaleItemId",
        {
          type: Sequelize.BIGINT,
          allowNull: true,
        }
      );

    }


    /*
    =====================================================
    MAKE SURE SALEITEMID MATCHES SALEITEMS.ID
    =====================================================
    */

    const [saleItemIdType] =
      await queryInterface.sequelize.query(`
        SELECT COLUMN_TYPE
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'SaleItems'
          AND COLUMN_NAME = 'id'
        LIMIT 1;
      `);


    if (saleItemIdType.length === 0) {
      throw new Error(
        "SaleItems.id could not be found."
      );
    }


    const exactSaleItemIdType =
      saleItemIdType[0].COLUMN_TYPE;


    await queryInterface.sequelize.query(`
      ALTER TABLE \`Commissions\`
      MODIFY COLUMN \`SaleItemId\`
      ${exactSaleItemIdType}
      NULL;
    `);


    /*
    =====================================================
    CHECK WHETHER FOREIGN KEY ALREADY EXISTS
    =====================================================
    */

    const [existingForeignKey] =
      await queryInterface.sequelize.query(`
        SELECT
          CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
          AND REFERENCED_TABLE_NAME = 'SaleItems'
          AND REFERENCED_COLUMN_NAME = 'id'
        LIMIT 1;
      `);


    /*
    =====================================================
    ADD FOREIGN KEY ONLY IF IT DOES NOT EXIST
    =====================================================
    */

    if (existingForeignKey.length === 0) {

      await queryInterface.sequelize.query(`
        ALTER TABLE \`Commissions\`
        ADD CONSTRAINT \`fk_commissions_sale_item\`
        FOREIGN KEY (\`SaleItemId\`)
        REFERENCES \`SaleItems\`(\`id\`)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
      `);

    }

  },


  async down(queryInterface) {

    /*
    =====================================================
    FIND FOREIGN KEY
    =====================================================
    */

    const [foreignKeys] =
      await queryInterface.sequelize.query(`
        SELECT
          CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'Commissions'
          AND COLUMN_NAME = 'SaleItemId'
          AND REFERENCED_TABLE_NAME = 'SaleItems'
          AND REFERENCED_COLUMN_NAME = 'id'
        LIMIT 1;
      `);


    /*
    =====================================================
    REMOVE FOREIGN KEY
    =====================================================
    */

    if (foreignKeys.length > 0) {

      await queryInterface.sequelize.query(`
        ALTER TABLE \`Commissions\`
        DROP FOREIGN KEY
        \`${foreignKeys[0].CONSTRAINT_NAME}\`;
      `);

    }

    /*
    =====================================================
    DO NOT REMOVE SaleItemId COLUMN
    =====================================================

    The previous migration is responsible for
    creating SaleItemId.

    This migration only manages the relationship.
    */

  }
};