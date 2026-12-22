const DataTypes=require("sequelize");
const sequelize=require("../config/db");
const User =require("../models/User");

const Staff = sequelize.define("Staff", {

    id: {
        type: DataTypes.BIGINT,
        autoIncrement: true,
        primaryKey: true
    },

    position: {
        type: DataTypes.STRING
    },

    salary: {
        type: DataTypes.DECIMAL(12,2),
        defaultValue: 0
    },


    employmentType: {
        type: DataTypes.ENUM(
            "salary",
            "commission",
            "salary_and_commission"
        )
    },

    hmoProvider: {
        type: DataTypes.STRING
    },

    hmoNumber: {
        type: DataTypes.STRING
    },

    commissionRate: {
        type: DataTypes.DECIMAL(5,2),
        defaultValue: 0
    },
    
    commissionCycle: {
        type: DataTypes.ENUM(
            "daily",
            "weekly",
            "monthly"
        ),
        defaultValue: "monthly"
    },
    qrCode:{
        type:DataTypes.STRING,
    
        unique:true
    },
    faceTemplateEncrypted: {
        type: DataTypes.TEXT("long"),
        allowNull: true,
    },
    faceEnrollmentStatus: {
        type: DataTypes.ENUM("not_enrolled", "enrolled"),
        allowNull: false,
        defaultValue: "not_enrolled",
    },
    faceEnrolledAt: {
        type: DataTypes.DATE,
        allowNull: true,
    },
});

User.hasOne(Staff);
Staff.belongsTo(User);

// Staff.hasMany(StaffPenalty, {
//     foreignKey: "StaffId",
//     as: "penalties",
//   });

module.exports=Staff;
