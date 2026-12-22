"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = "Attendances";

    const tables = await queryInterface.showAllTables();

    const tableExists = tables.some(
      (table) =>
        table === tableName ||
        table?.tableName === tableName ||
        table?.tableName === tableName.toLowerCase()
    );

    if (!tableExists) {
      throw new Error(
        `Table "${tableName}" does not exist. Create the Attendance table first.`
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
    // ATTENDANCE INFORMATION
    // =========================

    await addColumnIfMissing("attendanceDate", {
      type: Sequelize.DATEONLY,
      allowNull: false,
    });

    await addColumnIfMissing("clockIn", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnIfMissing("clockOut", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnIfMissing("workingHours", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    });

    await addColumnIfMissing("status", {
      type: Sequelize.ENUM("present", "absent", "late"),
      allowNull: false,
      defaultValue: "present",
    });

    await addColumnIfMissing("overtime", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    });

    // =========================
    // LATE / ABSENCE TRACKING
    // =========================

    await addColumnIfMissing("lateMinutes", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await addColumnIfMissing("isLate", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("absent", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    // =========================
    // DEVICE INFORMATION
    // =========================

    await addColumnIfMissing("clockInDevice", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await addColumnIfMissing("clockOutDevice", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    // =========================
    // PENALTY INFORMATION
    // =========================

    await addColumnIfMissing("penaltyApplied", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("penaltyType", {
      type: Sequelize.ENUM(
        "late",
        "absent",
        "overtime",
        "movement_overstay",
        "none"
      ),
      allowNull: false,
      defaultValue: "none",
    });

    await addColumnIfMissing("penaltyRate", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: false,
      defaultValue: 0,
    });

    await addColumnIfMissing("penaltyAmount", {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    });

    // =========================
    // EARLY CLOCK-OUT
    // =========================

    await addColumnIfMissing("earlyClockOut", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("earlyClockOutReason", {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    const tableName = "Attendances";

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
      "attendanceDate",
      "clockIn",
      "clockOut",
      "workingHours",
      "status",
      "overtime",
      "lateMinutes",
      "isLate",
      "absent",
      "clockInDevice",
      "clockOutDevice",
      "penaltyApplied",
      "penaltyType",
      "penaltyRate",
      "penaltyAmount",
      "earlyClockOut",
      "earlyClockOutReason",
    ];

    for (const column of columnsToRemove) {
      await removeColumnIfExists(column);
    }

    if (queryInterface.sequelize.getDialect() === "postgres") {
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_Attendances_status";'
      );

      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_Attendances_penaltyType";'
      );
    }
  },
};