"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = "CompanySettings";

    // Check whether the table exists
    const tables = await queryInterface.showAllTables();

    const tableExists = tables.some(
      (table) =>
        table === tableName ||
        table?.tableName === tableName ||
        table?.tableName === tableName.toLowerCase()
    );

    if (!tableExists) {
      throw new Error(
        `Table "${tableName}" does not exist. Create the CompanySettings table first.`
      );
    }

    const existingColumns = await queryInterface.describeTable(tableName);

    const addColumnIfMissing = async (columnName, definition) => {
      if (!existingColumns[columnName]) {
        await queryInterface.addColumn(
          tableName,
          columnName,
          definition
        );
      }
    };

    // =========================
    // COMPANY INFORMATION
    // =========================

    await addColumnIfMissing("companyName", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing("companyPhone", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing("companyEmail", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing("companyAddress", {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    // =========================
    // CURRENCY
    // =========================

    await addColumnIfMissing("currency", {
      type: Sequelize.STRING(10),
      allowNull: false,
      defaultValue: "NGN",
    });

    await addColumnIfMissing("currencySymbol", {
      type: Sequelize.STRING(10),
      allowNull: false,
      defaultValue: "NGN",
    });

    // =========================
    // SALES / COMMISSION
    // =========================

    await addColumnIfMissing("defaultCommissionRate", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10,
    });

    await addColumnIfMissing("loyaltyPointRate", {
      type: Sequelize.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 1,
    });

    // =========================
    // INVENTORY
    // =========================

    await addColumnIfMissing("lowStockThreshold", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 5,
    });

    await addColumnIfMissing("allowNegativeStock", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    // =========================
    // TAX
    // =========================

    await addColumnIfMissing("taxRate", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    });

    // =========================
    // SALES APPROVAL
    // =========================

    await addColumnIfMissing("autoApproveSales", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    // =========================
    // RECEIPT
    // =========================

    await addColumnIfMissing("receiptFooter", {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    // =========================
    // BUSINESS HOURS
    // =========================

    await addColumnIfMissing("openingTime", {
      type: Sequelize.TIME,
      allowNull: false,
      defaultValue: "08:00:00",
    });

    await addColumnIfMissing("closingTime", {
      type: Sequelize.TIME,
      allowNull: false,
      defaultValue: "17:00:00",
    });

    await addColumnIfMissing("workingHours", {
      type: Sequelize.DECIMAL(4, 2),
      allowNull: false,
      defaultValue: 8.0,
    });

    await addColumnIfMissing("gracePeriod", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 15,
    });

    await addColumnIfMissing("overtimeEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("earlyClockInMinutes", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 30,
    });

    // =========================
    // PENALTY SETTINGS
    // =========================

    await addColumnIfMissing("latePenaltyPercent", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10,
    });

    await addColumnIfMissing("overStayPenaltyPercent", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10,
    });

    await addColumnIfMissing("allowPenalty", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("movementTrackingEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("requireReasonForMovement", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("qrAttendanceEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("penaltyRate", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 10,
    });

    await addColumnIfMissing("penaltyBasis", {
      type: Sequelize.ENUM(
        "commission",
        "salary",
        "fixed_amount"
      ),
      allowNull: false,
      defaultValue: "commission",
    });

    await addColumnIfMissing("latePenaltyEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("absentPenaltyEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("movementOverstayPenaltyEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("overtimePenaltyEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("defaultPenaltyAmount", {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    });

    // =========================
    // KIOSK SETTINGS
    // =========================

    await addColumnIfMissing("kioskModeEnabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    await addColumnIfMissing("allowClockOutWithoutReturn", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("timezone", {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: "Africa/Lagos",
    });
  },

  async down(queryInterface, Sequelize) {
    const tableName = "CompanySettings";

    const tables = await queryInterface.showAllTables();

    const tableExists = tables.some(
      (table) =>
        table === tableName ||
        table?.tableName === tableName ||
        table?.tableName === tableName.toLowerCase()
    );

    if (!tableExists) {
      return;
    }

    const existingColumns = await queryInterface.describeTable(tableName);

    const removeColumnIfExists = async (columnName) => {
      if (existingColumns[columnName]) {
        await queryInterface.removeColumn(
          tableName,
          columnName
        );
      }
    };

    const columnsToRemove = [
      "companyName",
      "companyPhone",
      "companyEmail",
      "companyAddress",
      "currency",
      "currencySymbol",
      "defaultCommissionRate",
      "loyaltyPointRate",
      "lowStockThreshold",
      "allowNegativeStock",
      "taxRate",
      "autoApproveSales",
      "receiptFooter",
      "openingTime",
      "closingTime",
      "workingHours",
      "gracePeriod",
      "overtimeEnabled",
      "earlyClockInMinutes",
      "latePenaltyPercent",
      "overStayPenaltyPercent",
      "allowPenalty",
      "movementTrackingEnabled",
      "requireReasonForMovement",
      "qrAttendanceEnabled",
      "penaltyRate",
      "penaltyBasis",
      "latePenaltyEnabled",
      "absentPenaltyEnabled",
      "movementOverstayPenaltyEnabled",
      "overtimePenaltyEnabled",
      "defaultPenaltyAmount",
      "kioskModeEnabled",
      "allowClockOutWithoutReturn",
      "timezone",
    ];

    for (const column of columnsToRemove) {
      await removeColumnIfExists(column);
    }

    // Remove the ENUM type created by MySQL/PostgreSQL if necessary.
    if (queryInterface.sequelize.getDialect() === "postgres") {
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_CompanySettings_penaltyBasis";'
      );
    }
  },
};