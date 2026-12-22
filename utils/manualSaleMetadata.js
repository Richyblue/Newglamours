const { Op } = require("sequelize");
const ManualSale = require("../models/ManualSale");

const dateOnly = (value) => {
    if (!value) return null;
    if (typeof value === "string") return value.slice(0, 10);
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
    return null;
};

/** Attach manual-entry metadata without changing the Sale schema or sale data. */
const getManualSaleMetadata = async (sales = []) => {
    const saleIds = sales.map((sale) => sale?.id).filter(Boolean);
    if (!saleIds.length) return new Map();

    const records = await ManualSale.findAll({
        where: { SaleId: { [Op.in]: saleIds }, status: "approved" },
        attributes: ["SaleId", "transactionDate"],
        raw: true,
    });

    return new Map(records.map((record) => [String(record.SaleId), {
        transactionDate: dateOnly(record.transactionDate),
    }]));
};

const buildSaleDateMetadata = (sale, manualMetadata) => {
    const manual = manualMetadata?.get(String(sale?.id));
    const transactionDate = manual?.transactionDate || null;
    const recordedDate = dateOnly(sale?.createdAt);

    return {
        isManualSale: Boolean(manual),
        manualTransactionDate: transactionDate,
        isBackdated: Boolean(transactionDate && recordedDate && transactionDate < recordedDate),
    };
};

module.exports = { getManualSaleMetadata, buildSaleDateMetadata };
