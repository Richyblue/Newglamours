const User = require("./User");
const Staff = require("./Staff");
const StaffPenalty = require("./StaffPenalty");
const Attendance = require("./Attendance");
const StaffMovement = require("./StaffMovement");
const Service = require('./Service');
const ServiceCommission = require('./ServiceCommission')
const Product = require('./Product')

const ProductConsumption = require('./ProductConsumption')
const ProductConsumptionItem = require('./ProductConsumptionItem')
const InventoryMovement = require('./InventoryMovement')
const Commission =require("./Commission")
const Sale = require("./Sale")
const ManualSale = require("./ManualSale");

const models = {
  User,
  Staff,
  StaffPenalty,
  Attendance,
  StaffMovement,
  Service,
  ServiceCommission,
  Product,

  ProductConsumption,
  ProductConsumptionItem,
  InventoryMovement,
  Commission,
  Sale,
  ManualSale,
};

Object.values(models).forEach((model) => {
  if (typeof model.associate === "function") {
    model.associate(models);
  }
});

module.exports = models;