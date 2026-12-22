const { literal } = require("sequelize");

const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * Reporting date rule:
 * - Approved manually backdated sales use transactionDate.
 * - Normal POS sales (transactionDate NULL) use the calendar date of createdAt.
 *
 * Date strings are strictly validated before being interpolated into SQL.
 * The optional alias is the Sequelize model/table alias used by the query.
 */
const buildSalesDateConditions = ({ startDate, endDate, alias = "Sale" } = {}) => {
    if (startDate && !isValidDate(startDate)) throw new Error("Invalid startDate. Use YYYY-MM-DD.");
    if (endDate && !isValidDate(endDate)) throw new Error("Invalid endDate. Use YYYY-MM-DD.");
    if (startDate && endDate && startDate > endDate) throw new Error("startDate must not be after endDate.");

    const safeAlias = String(alias).replace(/[^a-zA-Z0-9_]/g, "");
    const reportingDate = `COALESCE(\`${safeAlias}\`.\`transactionDate\`, DATE(\`${safeAlias}\`.\`createdAt\`))`;
    const conditions = [];

    if (startDate) conditions.push(literal(`${reportingDate} >= '${startDate}'`));
    if (endDate) conditions.push(literal(`${reportingDate} <= '${endDate}'`));

    return conditions;
};

const getLocalDateString = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

module.exports = { buildSalesDateConditions, getLocalDateString, isValidDate };
