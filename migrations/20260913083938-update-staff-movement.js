"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableName = "StaffMovements";

    const tableExists = await queryInterface.showAllTables();

    if (!tableExists.includes(tableName)) {
      console.log(`Table ${tableName} does not exist. Migration skipped.`);
      return;
    }

    const tableDescription = await queryInterface.describeTable(tableName);

    const addColumnIfMissing = async (columnName, definition) => {
      if (!tableDescription[columnName]) {
        await queryInterface.addColumn(
          tableName,
          columnName,
          definition
        );

        console.log(`Added column: ${columnName}`);
      } else {
        console.log(`Column already exists: ${columnName}`);
      }
    };

    await addColumnIfMissing("reason", {
      type: Sequelize.ENUM(
        "restroom",
        "buy_material",
        "bank",
        "lunch",
        "official",
        "personal"
      ),
      allowNull: true,
    });

    await addColumnIfMissing("expectedReturn", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });

    await addColumnIfMissing("timeOut", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnIfMissing("timeIn", {
      type: Sequelize.DATE,
      allowNull: true,
    });

    await addColumnIfMissing("duration", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await addColumnIfMissing("status", {
      type: Sequelize.ENUM(
        "outside",
        "returned"
      ),
      allowNull: false,
      defaultValue: "outside",
    });

    await addColumnIfMissing("approvedBy", {
      type: Sequelize.BIGINT,
      allowNull: true,
    });

    await addColumnIfMissing("overStayed", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    });

    await addColumnIfMissing("overStayMinutes", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await addColumnIfMissing("penaltyApplied", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false,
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

    await addColumnIfMissing("remarks", {
      type: Sequelize.TEXT,
      allowNull: true,
    });
  },

  async down(queryInterface, Sequelize) {
    const tableName = "StaffMovements";

    const tableExists = await queryInterface.showAllTables();

    if (!tableExists.includes(tableName)) {
      return;
    }

    const tableDescription = await queryInterface.describeTable(tableName);

    const columnsToRemove = [
      "reason",
      "expectedReturn",
      "timeOut",
      "timeIn",
      "duration",
      "status",
      "approvedBy",
      "overStayed",
      "overStayMinutes",
      "penaltyApplied",
      "penaltyRate",
      "penaltyAmount",
      "remarks",
    ];

    for (const columnName of columnsToRemove) {
      if (tableDescription[columnName]) {
        await queryInterface.removeColumn(
          tableName,
          columnName
        );

        console.log(`Removed column: ${columnName}`);
      }
    }
  },
};