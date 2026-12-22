'use strict';

const { DataTypes } = require('sequelize');

function normalizeTableName(value) {
    return String(value).replace(/[^a-z0-9]/gi, '').toLowerCase().replace(/s$/, '');
}

async function resolveTable(queryInterface, candidates) {
    const tables = await queryInterface.showAllTables();
    const names = tables.map((entry) => typeof entry === 'string' ? entry : entry.tableName || entry.name);
    for (const candidate of candidates) {
        const found = names.find((name) => normalizeTableName(name) === normalizeTableName(candidate));
        if (found) return found;
    }
    throw new Error(`Could not locate table. Checked: ${candidates.join(', ')}. Found tables: ${names.join(', ')}`);
}

function matchingIntegerType(column) {
    const dbType = String(column?.type || '').toUpperCase();
    if (dbType.includes('BIGINT')) return DataTypes.BIGINT.UNSIGNED;
    if (dbType.includes('SMALLINT')) return DataTypes.SMALLINT.UNSIGNED;
    if (dbType.includes('MEDIUMINT')) return DataTypes.MEDIUMINT.UNSIGNED;
    if (dbType.includes('INT')) return DataTypes.INTEGER.UNSIGNED;
    throw new Error(`Cannot infer SaleItem primary-key type from database type: ${dbType || 'unknown'}`);
}

module.exports = {
    async up(queryInterface) {
        const saleItemTable = await resolveTable(queryInterface, ['sale_items', 'SaleItems', 'SaleItem']);
        const returnItemTable = await resolveTable(queryInterface, ['sales_return_items', 'SalesReturnItems', 'SalesReturnItem']);

        const saleItemDescription = await queryInterface.describeTable(saleItemTable);
        const returnItemDescription = await queryInterface.describeTable(returnItemTable);

        if (!saleItemDescription.costPrice) {
            await queryInterface.addColumn(saleItemTable, 'costPrice', {
                type: DataTypes.DECIMAL(12, 2),
                allowNull: true,
                comment: 'Product cost snapshot captured when the sale was created',
            });
        }

        if (!saleItemDescription.serviceType) {
            await queryInterface.addColumn(saleItemTable, 'serviceType', {
                type: DataTypes.ENUM('in_salon', 'home_service'),
                allowNull: true,
                comment: 'Service type snapshot captured when the sale was created',
            });
        }

        if (!returnItemDescription.SaleItemId) {
            await queryInterface.addColumn(returnItemTable, 'SaleItemId', {
                type: matchingIntegerType(saleItemDescription.id),
                allowNull: true,
                comment: 'Exact original SaleItem row being returned',
            });
        }
    },

    async down(queryInterface) {
        const saleItemTable = await resolveTable(queryInterface, ['sale_items', 'SaleItems', 'SaleItem']);
        const returnItemTable = await resolveTable(queryInterface, ['sales_return_items', 'SalesReturnItems', 'SalesReturnItem']);

        const saleItemDescription = await queryInterface.describeTable(saleItemTable);
        const returnItemDescription = await queryInterface.describeTable(returnItemTable);

        if (returnItemDescription.SaleItemId) {
            await queryInterface.removeColumn(returnItemTable, 'SaleItemId');
        }
        if (saleItemDescription.serviceType) {
            await queryInterface.removeColumn(saleItemTable, 'serviceType');
        }
        if (saleItemDescription.costPrice) {
            await queryInterface.removeColumn(saleItemTable, 'costPrice');
        }
    },
};
