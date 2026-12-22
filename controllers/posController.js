const sequelize = require("../config/db");

const Sale = require("../models/Sale");
const SaleItem = require("../models/saleItem");

const Product = require("../models/Product");
const Service = require("../models/Service");

const Customer = require("../models/Customer");
const Staff = require("../models/Staff");

const Commission = require("../models/Commission");
const ServiceCommission = require("../models/ServiceCommission");

const LoyaltyCard = require("../models/loyaltyCard");
const LoyaltyTransaction = require("../models/loyaltyTransaction");

const ProductConsumption = require("../models/ProductConsumption");
const ProductConsumptionItem = require("../models/ProductConsumptionItem");
const ManualSale = require("../models/ManualSale");
const StaffTip = require("../models/StaffTip");


/*
 * Internal manual-sale approval context.
 *
 * This property is assigned only by approveManualSale below. Do not accept
 * this value from req.body or expose it as a client-controlled parameter.
 */

const parseManualSaleData = (data) => {
    if (!data) return {};

    if (typeof data === "object") {
        return data;
    }

    if (typeof data === "string") {
        try {
            return JSON.parse(data);
        } catch (error) {
            throw new Error("Manual sale data contains invalid JSON");
        }
    }

    throw new Error("Manual sale data is invalid");
};

exports.createPOSSale = async (req, res) => {

    const transaction = await sequelize.transaction();
    let manualSaleRecord = null;
    const manualApprovalContext = req._manualSaleApprovalContext || null;

    try {

        /*
         * Lock the pending manual-sale row before processing. The lock and the
         * official sale creation happen in the same DB transaction.
         */
        if (manualApprovalContext) {
            manualSaleRecord = await ManualSale.findByPk(
                manualApprovalContext.manualSaleId,
                {
                    transaction,
                    lock: transaction.LOCK.UPDATE,
                }
            );

            if (!manualSaleRecord) {
                await transaction.rollback();
                return res.status(404).json({
                    success: false,
                    message: "Manual sale submission not found",
                });
            }

            if (manualSaleRecord.status !== "pending") {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: `This manual sale is already ${manualSaleRecord.status}`,
                });
            }

            if (manualSaleRecord.SaleId) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: "This manual sale has already been processed",
                });
            }

            const savedSaleData = parseManualSaleData(manualSaleRecord.saleData);

if (
    !savedSaleData ||
    !Array.isArray(savedSaleData.items) ||
    savedSaleData.items.length === 0
) {
    throw new Error("Manual sale data is invalid or contains no items");
}

// The approved request's saved data is the source of truth.
req.body = {
    ...savedSaleData,
    transactionDate: manualSaleRecord.transactionDate,
};
        }

        const {
            customerId,

            /*
             * LEGACY SINGLE STAFF FIELD
             *
             * Keep this for old POS requests.
             */
            serviceProviderId,

            /*
             * NEW MULTI-STAFF ASSIGNMENT
             *
             * Example:
             *
             * [
             *   { serviceId: 1, staffId: 5 },
             *   { serviceId: 2, staffId: 7 },
             *   { serviceId: 3, staffId: 9 }
             * ]
             */
            serviceStaffAssignments = [],

            // Optional staff tips are accepted for manual-sale approval only.
            staffTips = [],

            standTag,
            cardNumber,

            items,

            discount = 0,

            paymentMethod = "cash",

            usePoints = false,
            redeemPoints = 0,

            note = "",

            serviceType = "in_salon",
            transactionDate: submittedTransactionDate,

        } = req.body;


        /*
        |--------------------------------------------------------------------------
        | VALIDATE ITEMS
        |--------------------------------------------------------------------------
        */

        if (
            !Array.isArray(items) ||
            items.length === 0
        ) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "No items selected"
            });
        }


        /*
        |--------------------------------------------------------------------------
        | VALIDATE SERVICE TYPE
        |--------------------------------------------------------------------------
        */

        const allowedServiceTypes = [
            "in_salon",
            "home_service"
        ];

        if (
            !allowedServiceTypes.includes(
                serviceType
            )
        ) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message: "Invalid service type"
            });
        }


        /*
        |--------------------------------------------------------------------------
        | NORMALIZE SERVICE STAFF ASSIGNMENTS
        |--------------------------------------------------------------------------
        |
        | We use a Map keyed by SERVICE ID.
        |
        | Example:
        |
        | service 10 -> staff 5
        | service 20 -> staff 7
        | service 30 -> staff 9
        |
        |--------------------------------------------------------------------------
        */

        const serviceStaffMap = new Map();


        if (
            Array.isArray(
                serviceStaffAssignments
            )
        ) {

            for (
                const assignment
                of serviceStaffAssignments
            ) {

                const serviceId =
                    Number(
                        assignment?.serviceId
                    );

                const staffId =
                    Number(
                        assignment?.staffId
                    );


                if (
                    Number.isInteger(
                        serviceId
                    ) &&
                    serviceId > 0 &&
                    Number.isInteger(
                        staffId
                    ) &&
                    staffId > 0
                ) {

                    serviceStaffMap.set(
                        serviceId,
                        staffId
                    );
                }
            }
        }


        /*
        |--------------------------------------------------------------------------
        | GET SERVICES IN CART
        |--------------------------------------------------------------------------
        */

        const cartServiceIds = [
            ...new Set(

                items
                    .filter(
                        item =>
                            item.type ===
                            "service"
                    )
                    .map(
                        item =>
                            Number(
                                item.serviceId ||
                                item.id
                            )
                    )
                    .filter(
                        id =>
                            Number.isInteger(id) &&
                            id > 0
                    )

            )
        ];


        /*
        |--------------------------------------------------------------------------
        | HOME SERVICE VALIDATION
        |--------------------------------------------------------------------------
        */

        if (
            serviceType ===
            "home_service"
        ) {

            /*
             * For home service, a provider must be
             * selected using the multi-staff assignment
             * or the legacy provider field.
             */

            if (
                serviceStaffMap.size === 0 &&
                !serviceProviderId
            ) {

                await transaction.rollback();

                return res.status(400).json({
                    success: false,
                    message:
                        "Please select a service provider for home service."
                });
            }
        }


        /*
        |--------------------------------------------------------------------------
        | VALIDATE PAYMENT METHOD
        |--------------------------------------------------------------------------
        */

        const allowedPaymentMethods = [
            "cash",
            "transfer",
            "pos",
            "mixed"
        ];

        if (
            !allowedPaymentMethods.includes(
                paymentMethod
            )
        ) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message:
                    "Invalid payment method"
            });
        }


        /*
        |--------------------------------------------------------------------------
        | VALIDATE DISCOUNT
        |--------------------------------------------------------------------------
        */

        const numericDiscount =
            Number(
                discount || 0
            );


        if (
            !Number.isFinite(
                numericDiscount
            ) ||
            numericDiscount < 0
        ) {

            await transaction.rollback();

            return res.status(400).json({
                success: false,
                message:
                    "Invalid discount amount"
            });
        }


        /*
        |--------------------------------------------------------------------------
        | RECEIPT NUMBER
        |--------------------------------------------------------------------------
        */

        const effectiveTransactionDate = manualApprovalContext
            ? String(submittedTransactionDate || "").slice(0, 10)
            : new Date().toISOString().slice(0, 10);

            if (
                manualApprovalContext &&
                !/^\d{4}-\d{2}-\d{2}$/.test(effectiveTransactionDate)
            ) {
                throw new Error("A valid historical transaction date is required");
            }

        const receiptNumber =
            `SAL-${Date.now()}-${Math.floor(Math.random() * 1000)}`;


        /*
        |--------------------------------------------------------------------------
        | CUSTOMER
        |--------------------------------------------------------------------------
        */

        let customer = null;


        if (customerId) {

            customer =
                await Customer.findByPk(
                    customerId,
                    {
                        transaction,
                        lock:
                            transaction.LOCK.UPDATE
                    }
                );


            if (!customer) {

                await transaction.rollback();

                return res.status(400).json({
                    success: false,
                    message:
                        "Customer not found"
                });
            }
        }


        /*
        |--------------------------------------------------------------------------
        | PRODUCT CONSUMPTIONS
        |--------------------------------------------------------------------------
        */

        const consumptionIds = [
            ...new Set(

                items
                    .filter(
                        item =>
                            item.type ===
                            "product" &&
                            item.consumptionId
                    )
                    .map(
                        item =>
                            Number(
                                item.consumptionId
                            )
                    )
                    .filter(
                        id =>
                            Number.isInteger(id) &&
                            id > 0
                    )

            )
        ];


        const consumptionRecords =
            new Map();


        /*
        |--------------------------------------------------------------------------
        | LOAD CONSUMPTION RECORDS
        |--------------------------------------------------------------------------
        */

        for (
            const consumptionId
            of consumptionIds
        ) {

            const consumption =
                await ProductConsumption.findByPk(
                    consumptionId,
                    {
                        include: [
                            {
                                model:
                                    ProductConsumptionItem,

                                as:
                                    "Items",

                                include: [
                                    {
                                        model:
                                            Product,

                                        as:
                                            "Product"
                                    }
                                ]
                            }
                        ],

                        transaction,

                        lock:
                            transaction.LOCK.UPDATE
                    }
                );


            if (!consumption) {

                throw new Error(
                    `Product consumption #${consumptionId} was not found`
                );
            }


            if (
                consumption.status !==
                "approved"
            ) {

                throw new Error(
                    `Product consumption ${consumption.reference_number} is not approved`
                );
            }


            if (
                consumption.sale_id
            ) {

                throw new Error(
                    `Product consumption ${consumption.reference_number} has already been billed`
                );
            }


            if (
                !consumption.Items ||
                consumption.Items.length === 0
            ) {

                throw new Error(
                    `Product consumption ${consumption.reference_number} has no products`
                );
            }


            consumptionRecords.set(
                consumptionId,
                consumption
            );
        }


        /*
        |--------------------------------------------------------------------------
        | VALIDATE CONSUMPTION QUANTITIES
        |--------------------------------------------------------------------------
        */

        for (
            const [
                consumptionId,
                consumption
            ]
            of consumptionRecords
        ) {

            const cartItems =
                items.filter(
                    item =>
                        item.type ===
                            "product" &&
                        Number(
                            item.consumptionId
                        ) ===
                        Number(
                            consumptionId
                        )
                );


            const expected =
                new Map();


            for (
                const consumptionItem
                of consumption.Items
            ) {

                expected.set(
                    Number(
                        consumptionItem.product_id
                    ),
                    Number(
                        consumptionItem.quantity
                    )
                );
            }


            const actual =
                new Map();


            for (
                const cartItem
                of cartItems
            ) {

                const productId =
                    Number(
                        cartItem.productId ||
                        cartItem.id
                    );

                const quantity =
                    Number(
                        cartItem.quantity ||
                        0
                    );


                actual.set(
                    productId,
                    (
                        actual.get(
                            productId
                        ) || 0
                    ) +
                    quantity
                );
            }


            /*
            |--------------------------------------------------------------------------
            | CHECK EXPECTED PRODUCTS
            |--------------------------------------------------------------------------
            */

            for (
                const [
                    productId,
                    expectedQuantity
                ]
                of expected
            ) {

                const actualQuantity =
                    actual.get(
                        productId
                    ) || 0;


                if (
                    actualQuantity !==
                    expectedQuantity
                ) {

                    const consumptionItem =
                        consumption.Items.find(
                            item =>
                                Number(
                                    item.product_id
                                ) ===
                                productId
                        );


                    const productName =
                        consumptionItem?.Product?.name ||
                        `Product #${productId}`;


                    throw new Error(
                        `Consumption ${consumption.reference_number} requires ${expectedQuantity} × ${productName}`
                    );
                }
            }


            /*
            |--------------------------------------------------------------------------
            | CHECK EXTRA PRODUCTS
            |--------------------------------------------------------------------------
            */

            for (
                const [
                    productId
                ]
                of actual
            ) {

                if (
                    !expected.has(
                        productId
                    )
                ) {

                    throw new Error(
                        `Product #${productId} does not belong to consumption ${consumption.reference_number}`
                    );
                }
            }
        }


        /*
        |--------------------------------------------------------------------------
        | SALE TYPE
        |--------------------------------------------------------------------------
        */

        const hasProduct =
            items.some(
                item =>
                    item.type ===
                    "product"
            );


        const hasService =
            items.some(
                item =>
                    item.type ===
                    "service"
            );


        let saleType =
            "service";


        if (
            hasProduct &&
            hasService
        ) {

            saleType =
                "mixed";

        } else if (
            hasProduct
        ) {

            saleType =
                "product";
        }


        /*
        |--------------------------------------------------------------------------
        | CREATE SALE
        |--------------------------------------------------------------------------
        |
        | Sale.ServiceProviderId is retained for
        | backward compatibility.
        |
        | Each service provider is stored on its own
        | SaleItem.ServiceProviderId.
        |
        |--------------------------------------------------------------------------
        */

        const sale =
            await Sale.create(
                {

                    CustomerId:
                        customerId ||
                        null,

                    RecordedById:
                        req.user.id,

                    ServiceProviderId:
                        serviceProviderId ||
                        null,

                    receiptNumber,

                    saleType,

                    StandTag:
                        standTag ||
                        null,

                    CardNumber:
                        cardNumber ||
                        null,

                    subtotal:
                        0,

                    discount:
                        numericDiscount,

                    pointsUsed:
                        0,

                    paymentMethod,

                    totalAmount:
                        0,

                    transactionDate: effectiveTransactionDate,

                    approvalStatus:
                        "approved"
                },

                {
                    transaction
                }
            );


        /*
        |--------------------------------------------------------------------------
        | TOTALS
        |--------------------------------------------------------------------------
        */

        let subtotal = 0;

        let totalAmount = 0;

        let pointsUsed = 0;

        let serviceTotal = 0;

        let totalStaffCommission = 0;


        const saleItems = [];

        const commissionItems = [];


        /*
        |--------------------------------------------------------------------------
        | PROCESS CART
        |--------------------------------------------------------------------------
        */

        for (
            const item
            of items
        ) {


            /*
            |--------------------------------------------------------------------------
            | SERVICE
            |--------------------------------------------------------------------------
            */

            if (
                item.type ===
                "service"
            ) {

                const serviceId =
                    Number(
                        item.serviceId ||
                        item.id
                    );


                const service =
                    await Service.findByPk(
                        serviceId,
                        {
                            transaction
                        }
                    );


                if (!service) {

                    throw new Error(
                        `Service #${serviceId} not found`
                    );
                }


                const quantity =
                    Number(
                        item.quantity ||
                        1
                    );


                if (
                    quantity <= 0
                ) {

                    throw new Error(
                        `Invalid quantity for ${service.name}`
                    );
                }


                const price =
                    item.price !== undefined &&
                    item.price !== null &&
                    item.price !== ""
                        ? Number(
                            item.price
                        )
                        : Number(
                            service.price
                        );


                if (
                    !Number.isFinite(
                        price
                    ) ||
                    price < 0
                ) {

                    throw new Error(
                        `Invalid price for ${service.name}`
                    );
                }


                const itemSubtotal =
                    price *
                    quantity;


                serviceTotal +=
                    itemSubtotal;


                /*
                |--------------------------------------------------------------------------
                | FIND STAFF FOR THIS EXACT SERVICE
                |--------------------------------------------------------------------------
                |
                | Explicit service assignment wins.
                | Legacy provider is used as fallback.
                |
                |--------------------------------------------------------------------------
                */

                let assignedStaffId = null;


                if (
                    serviceStaffMap.has(
                        serviceId
                    )
                ) {

                    assignedStaffId =
                        Number(
                            serviceStaffMap.get(
                                serviceId
                            )
                        );

                } else if (
                    serviceProviderId
                ) {

                    assignedStaffId =
                        Number(
                            serviceProviderId
                        );
                }


                /*
                |--------------------------------------------------------------------------
                | VERIFY STAFF
                |--------------------------------------------------------------------------
                */

                let assignedStaff = null;


                if (
                    assignedStaffId
                ) {

                    assignedStaff =
                        await Staff.findByPk(
                            assignedStaffId,
                            {
                                transaction
                            }
                        );


                    if (!assignedStaff) {

                        throw new Error(
                            `Selected service provider #${assignedStaffId} for ${service.name} was not found`
                        );
                    }
                }


                /*
                |--------------------------------------------------------------------------
                | CREATE SALE ITEM
                |--------------------------------------------------------------------------
                |
                | Each service line stores its own staff.
                |
                |--------------------------------------------------------------------------
                */

                const createdSaleItem =
                    await SaleItem.create(
                        {

                            SaleId:
                                sale.id,

                            ServiceId:
                                service.id,

                            ServiceProviderId:
                                assignedStaffId,

                            itemType:
                                "service",

                            // Snapshot the service classification at sale time.
                            serviceType:
                                service.serviceType || serviceType,

                            quantity,

                            price,

                            subtotal:
                                itemSubtotal
                        },

                        {
                            transaction
                        }
                    );


                /*
                |--------------------------------------------------------------------------
                | COMMISSION RATE PRIORITY
                |--------------------------------------------------------------------------
                |
                | 1. Staff Management: primary source
                | 2. Service Commission: optional fallback
                | 3. Default: 40%
                |
                |--------------------------------------------------------------------------
                */

                let commissionRate = null;

                const staffCommissionRate =
                    assignedStaff?.commissionRate;


                /*
                |--------------------------------------------------------------------------
                | PRIORITY 1: STAFF MANAGEMENT
                |--------------------------------------------------------------------------
                */

                if (
                    staffCommissionRate !== undefined &&
                    staffCommissionRate !== null &&
                    staffCommissionRate !== ""
                ) {

                    const parsedStaffRate =
                        Number(
                            staffCommissionRate
                        );


                    if (
                        !Number.isFinite(
                            parsedStaffRate
                        )
                    ) {

                        throw new Error(
                            `Invalid staff commission percentage for ${
                                assignedStaff?.name ||
                                "assigned staff"
                            }.`
                        );
                    }


                    commissionRate =
                        parsedStaffRate;
                }


                /*
                |--------------------------------------------------------------------------
                | PRIORITY 2: SERVICE COMMISSION
                |--------------------------------------------------------------------------
                |
                | Only used when Staff Management does not
                | have a commission rate saved.
                |
                |--------------------------------------------------------------------------
                */

                if (
                    commissionRate === null
                ) {

                    const serviceCommission =
                        await ServiceCommission.findOne(
                            {
                                where: {
                                    service_id:
                                        service.id,

                                    is_active:
                                        true
                                },

                                transaction
                            }
                        );


                    if (
                        serviceCommission
                    ) {

                        const configuredServiceRate =
                            serviceType ===
                            "home_service"

                                ? serviceCommission
                                    .home_service_staff_percentage

                                : serviceCommission
                                    .in_salon_staff_percentage;


                        if (
                            configuredServiceRate !== undefined &&
                            configuredServiceRate !== null &&
                            configuredServiceRate !== ""
                        ) {

                            const parsedServiceRate =
                                Number(
                                    configuredServiceRate
                                );


                            if (
                                Number.isFinite(
                                    parsedServiceRate
                                )
                            ) {

                                commissionRate =
                                    parsedServiceRate;
                            }
                        }
                    }
                }


                /*
                |--------------------------------------------------------------------------
                | PRIORITY 3: DEFAULT COMMISSION
                |--------------------------------------------------------------------------
                */

                if (
                    commissionRate === null
                ) {

                    commissionRate = 40;
                }


                /*
                |--------------------------------------------------------------------------
                | VALIDATE COMMISSION RATE
                |--------------------------------------------------------------------------
                */

                if (
                    commissionRate < 0 ||
                    commissionRate > 100
                ) {

                    throw new Error(
                        `Invalid commission percentage for ${service.name}.`
                    );
                }


                /*
                |--------------------------------------------------------------------------
                | COMMISSION AMOUNT
                |--------------------------------------------------------------------------
                */

                const commissionAmount =
                    (
                        itemSubtotal *
                        commissionRate
                    ) /
                    100;


                /*
                |--------------------------------------------------------------------------
                | TOTAL STAFF COMMISSION
                |--------------------------------------------------------------------------
                */

                if (
                    assignedStaffId
                ) {

                    totalStaffCommission +=
                        commissionAmount;
                }


                /*
                |--------------------------------------------------------------------------
                | COMMISSION ITEM
                |--------------------------------------------------------------------------
                */

                commissionItems.push(
                    {

                        staffId:
                            assignedStaffId,

                        staffName:
                            assignedStaff?.name ||
                            assignedStaff?.fullname ||
                            assignedStaff?.fullName ||
                            null,

                        saleItemId:
                            createdSaleItem.id,

                        serviceId:
                            service.id,

                        serviceName:
                            service.name,

                        serviceAmount:
                            itemSubtotal,

                        serviceType,

                        commissionRate,

                        commissionAmount

                    }
                );


                /*
                |--------------------------------------------------------------------------
                | SALE RESPONSE ITEM
                |--------------------------------------------------------------------------
                */

                saleItems.push(
                    {

                        id:
                            service.id,

                        saleItemId:
                            createdSaleItem.id,

                        name:
                            service.name,

                        quantity,

                        price,

                        subtotal:
                            itemSubtotal,

                        type:
                            "service",

                        serviceType,

                        serviceProviderId:
                            assignedStaffId,

                        staffId:
                            assignedStaffId,

                        staffName:
                            assignedStaff?.name ||
                            assignedStaff?.fullname ||
                            assignedStaff?.fullName ||
                            null,

                        commissionRate,

                        staffCommission:
                            assignedStaffId
                                ? commissionAmount
                                : 0

                    }
                );

            }


            /*
            |--------------------------------------------------------------------------
            | PRODUCT
            |--------------------------------------------------------------------------
            */

            if (
                item.type ===
                "product"
            ) {

                const product =
                    await Product.findByPk(
                        item.productId ||
                        item.id,
                        {
                            transaction,

                            lock:
                                transaction.LOCK.UPDATE
                        }
                    );


                if (!product) {

                    throw new Error(
                        "Product not found"
                    );
                }


                const quantity =
                    Number(
                        item.quantity ||
                        1
                    );


                if (
                    quantity <= 0
                ) {

                    throw new Error(
                        `Invalid quantity for ${product.name}`
                    );
                }


                const consumptionId =
                    item.consumptionId
                        ? Number(
                            item.consumptionId
                        )
                        : null;


                /*
                |--------------------------------------------------------------------------
                | PRODUCT FROM CONSUMPTION
                |--------------------------------------------------------------------------
                */

                if (
                    consumptionId
                ) {

                    const consumption =
                        consumptionRecords.get(
                            consumptionId
                        );


                    if (!consumption) {

                        throw new Error(
                            `Product consumption ${consumptionId} was not found`
                        );
                    }


                    const consumptionItem =
                        consumption.Items.find(
                            record =>
                                Number(
                                    record.product_id
                                ) ===
                                Number(
                                    product.id
                                )
                        );


                    if (!consumptionItem) {

                        throw new Error(
                            `${product.name} does not belong to consumption ${consumption.reference_number}`
                        );
                    }


                    const approvedQuantity =
                        Number(
                            consumptionItem.quantity
                        );


                    if (
                        quantity !==
                        approvedQuantity
                    ) {

                        throw new Error(
                            `${product.name} must be billed as quantity ${approvedQuantity} for consumption ${consumption.reference_number}`
                        );
                    }


                    const price = manualApprovalContext &&
                        item.price !== undefined &&
                        item.price !== null &&
                        item.price !== ""
                            ? Number(item.price)
                            : Number(product.sellingPrice);

                    if (!Number.isFinite(price) || price < 0) {
                        throw new Error(`Invalid price for ${product.name}`);
                    }


                    const itemSubtotal =
                        price *
                        quantity;


                    await SaleItem.create(
                        {

                            SaleId:
                                sale.id,

                            ProductId:
                                product.id,

                            itemType:
                                "product",

                            // Snapshot historical product cost at the time of sale.
                            costPrice:
                                Number(product.costPrice || 0),

                            quantity,

                            price,

                            subtotal:
                                itemSubtotal

                        },

                        {
                            transaction
                        }
                    );


                    saleItems.push(
                        {

                            id:
                                product.id,

                            name:
                                product.name,

                            quantity,

                            price,

                            subtotal:
                                itemSubtotal,

                            type:
                                "product",

                            consumptionId:
                                consumption.id,

                            consumptionReference:
                                consumption.reference_number,

                            collectedByStaffId:
                                consumption.staff_id

                        }
                    );


                    subtotal +=
                        itemSubtotal;

                } else {


                    /*
                    |--------------------------------------------------------------------------
                    | NORMAL PRODUCT SALE
                    |--------------------------------------------------------------------------
                    */

                    if (
                        Number(
                            product.quantity
                        ) < quantity
                    ) {

                        throw new Error(
                            `${product.name} out of stock`
                        );
                    }


                    const price = manualApprovalContext &&
                        item.price !== undefined &&
                        item.price !== null &&
                        item.price !== ""
                            ? Number(item.price)
                            : Number(product.sellingPrice);

                    if (!Number.isFinite(price) || price < 0) {
                        throw new Error(`Invalid price for ${product.name}`);
                    }


                    const itemSubtotal =
                        price *
                        quantity;


                    await SaleItem.create(
                        {

                            SaleId:
                                sale.id,

                            ProductId:
                                product.id,

                            itemType:
                                "product",

                            // Snapshot historical product cost at the time of sale.
                            costPrice:
                                Number(product.costPrice || 0),

                            quantity,

                            price,

                            subtotal:
                                itemSubtotal

                        },

                        {
                            transaction
                        }
                    );


                    /*
                    |--------------------------------------------------------------------------
                    | DEDUCT STOCK
                    |--------------------------------------------------------------------------
                    */

                    product.quantity =
                        Number(
                            product.quantity
                        ) -
                        quantity;


                    await product.save(
                        {
                            transaction
                        }
                    );


                    saleItems.push(
                        {

                            id:
                                product.id,

                            name:
                                product.name,

                            quantity,

                            price,

                            subtotal:
                                itemSubtotal,

                            type:
                                "product"

                        }
                    );


                    subtotal +=
                        itemSubtotal;
                }
            }
        }


        /*
        |--------------------------------------------------------------------------
        | CALCULATE TOTAL
        |--------------------------------------------------------------------------
        */

        /*
         * Product subtotals have already been
         * added.
         *
         * Add service subtotals here.
         */

        for (
            const saleItem
            of saleItems
        ) {

            if (
                saleItem.type ===
                "service"
            ) {

                subtotal +=
                    Number(
                        saleItem.subtotal ||
                        0
                    );
            }
        }


        totalAmount =
            subtotal -
            numericDiscount;


        if (
            totalAmount < 0
        ) {

            throw new Error(
                "Discount cannot be greater than subtotal"
            );
        }


        /*
        |--------------------------------------------------------------------------
        | LOYALTY POINTS
        |--------------------------------------------------------------------------
        */

        let earnedPoints = 0;


        if (
            customer
        ) {

            earnedPoints =
                Math.floor(
                    totalAmount /
                    1000
                );


            customer.loyaltyPoints =
                Number(
                    customer.loyaltyPoints ||
                    0
                ) +
                earnedPoints;


            await customer.save(
                {
                    transaction
                }
            );


            await LoyaltyTransaction.create(
                {

                    CustomerId:
                        customer.id,

                    type:
                        "earn",

                    points:
                        earnedPoints,

                    reference:
                        receiptNumber

                },
                {
                    transaction
                }
            );
        }


        /*
        |--------------------------------------------------------------------------
        | UPDATE SALE
        |--------------------------------------------------------------------------
        */

        sale.subtotal =
            subtotal;

        sale.discount =
            numericDiscount;

        sale.pointsUsed =
            pointsUsed;

        sale.paymentMethod =
            paymentMethod;

        sale.totalAmount =
            totalAmount;


        await sale.save(
            {
                transaction
            }
        );


        /*
        |--------------------------------------------------------------------------
        | CREATE ONE COMMISSION PER SERVICE LINE
        |--------------------------------------------------------------------------
        |
        | We create a separate commission record for
        | every service assigned to a staff member.
        |
        |--------------------------------------------------------------------------
        */

        for (
            const commissionItem
            of commissionItems
        ) {

            if (
                !commissionItem.staffId
            ) {

                continue;
            }


            const staff =
                await Staff.findByPk(
                    commissionItem.staffId,
                    {
                        transaction
                    }
                );


            if (!staff) {

                throw new Error(
                    `Staff #${commissionItem.staffId} was not found`
                );
            }


            const employmentType =
                String(
                    staff.employmentType ||
                    ""
                ).toLowerCase();


            /*
            |--------------------------------------------------------------------------
            | ONLY COMMISSION-ELIGIBLE STAFF
            |--------------------------------------------------------------------------
            */

            if (
                employmentType !==
                    "commission" &&
                employmentType !==
                    "salary_and_commission"
            ) {

                continue;
            }


            /*
            |--------------------------------------------------------------------------
            | CREATE COMMISSION
            |--------------------------------------------------------------------------
            */

            await Commission.create(
                {

                    StaffId:
                        staff.id,

                    SaleId:
                        sale.id,

                    ServiceId:
                        commissionItem.serviceId,

                    SaleItemId:
                        commissionItem.saleItemId,

                    commissionRate:
                        commissionItem.commissionRate,

                    commissionAmount:
                        commissionItem.commissionAmount,

                    commissionDate:
                        effectiveTransactionDate,

                    status:
                        "pending",

                    paidAmount:
                        0

                },

                {
                    transaction
                }
            );
        }


        /*
        |--------------------------------------------------------------------------
        | COMPLETE PRODUCT CONSUMPTIONS
        |--------------------------------------------------------------------------
        */

        for (
            const consumption
            of consumptionRecords.values()
        ) {

            if (
                consumption.sale_id
            ) {

                throw new Error(
                    `Product consumption ${consumption.reference_number} has already been billed`
                );
            }


            consumption.sale_id =
                sale.id;


            await consumption.save(
                {
                    transaction
                }
            );
        }


        /*
        |--------------------------------------------------------------------------
        | COMMIT
        |--------------------------------------------------------------------------
        */

        // Record manual-sale tips inside the same transaction as the sale.
        // This guarantees that rejected/failed approvals never leave orphan tips.
        // The manual-sale row is locked and can only be approved once, preventing duplicates.
        if (manualSaleRecord && Array.isArray(staffTips) && staffTips.length > 0) {
            const recordedById = req.user?.id || req.user?.userId || req.user?.user_id;
            if (!recordedById) {
                throw new Error("Authenticated user is required to record staff tips");
            }

            for (const tip of staffTips) {
                const tipStaffId = Number(tip?.staffId);
                const tipAmount = Number(tip?.amount);
                const tipPaymentMethod = String(tip?.paymentMethod || "cash").toLowerCase();

                if (!Number.isInteger(tipStaffId) || tipStaffId <= 0 || !Number.isFinite(tipAmount) || tipAmount <= 0) {
                    throw new Error("Each staff tip must have a valid staff member and amount");
                }
                if (!["cash", "pos", "transfer"].includes(tipPaymentMethod)) {
                    throw new Error("Staff tip payment method is invalid");
                }

                const tipStaff = await Staff.findByPk(tipStaffId, { transaction });
                if (!tipStaff) {
                    throw new Error(`Staff member ${tipStaffId} for a tip was not found`);
                }

                await StaffTip.create({
                    staffId: tipStaffId,
                    customerId: customerId || null,
                    saleId: sale.id,
                    amount: tipAmount,
                    paymentMethod: tipPaymentMethod,
                    note: tip.note ? String(tip.note).trim() : null,
                    status: "recorded",
                    recordedById,
                }, { transaction });
            }
        }

        if (manualSaleRecord) {
            manualSaleRecord.status = "approved";
            manualSaleRecord.SaleId = sale.id;
            manualSaleRecord.approvedById = manualApprovalContext.approvedById;
            manualSaleRecord.approvedAt = new Date();
            manualSaleRecord.processingStartedAt =
                manualSaleRecord.processingStartedAt || new Date();
            await manualSaleRecord.save({ transaction });
        }

        await transaction.commit();


        /*
        |--------------------------------------------------------------------------
        | RESPONSE
        |--------------------------------------------------------------------------
        */

        return res.status(201).json(
            {

                success: true,

                message:
                    "Sale completed successfully",

                sale: {

                    id:
                        sale.id,

                    receiptNumber,

                    customer:
                        customer?.fullname ||
                        "Walk-in Customer",

                    /*
                     * LEGACY FIELD
                     */
                    serviceProviderId:
                        serviceProviderId
                            ? Number(
                                serviceProviderId
                            )
                            : null,

                    /*
                     * COMPLETE STAFF ASSIGNMENTS
                     */
                    serviceStaffAssignments:
                        commissionItems.map(
                            item => ({

                                serviceId:
                                    item.serviceId,

                                serviceName:
                                    item.serviceName,

                                staffId:
                                    item.staffId,

                                staffName:
                                    item.staffName,

                                saleItemId:
                                    item.saleItemId

                            })
                        ),

                    serviceType,

                    StandTag:
                        sale.StandTag,

                    CardNumber:
                        sale.CardNumber,

                    items:
                        saleItems,

                    subtotal,

                    discount:
                        numericDiscount,

                    pointsUsed,

                    paymentMethod,

                    totalAmount,

                    serviceTotal,

                    staffCommission:
                        totalStaffCommission,

                    commissionItems,

                    loyaltyPointsEarned:
                        earnedPoints,

                    remainingPoints:
                        customer?.loyaltyPoints ||
                        0,

                    productConsumptions:
                        [
                            ...consumptionRecords.values()
                        ].map(
                            consumption => ({

                                id:
                                    consumption.id,

                                referenceNumber:
                                    consumption.reference_number,

                                staffId:
                                    consumption.staff_id,

                                saleId:
                                    sale.id

                            })
                        )

                }

            }
        );

    } catch (error) {

        try {

            await transaction.rollback();

        } catch (rollbackError) {

            console.error(
                "TRANSACTION ROLLBACK ERROR:",
                rollbackError
            );
        }


        console.error(
            "CREATE POS SALE ERROR:",
            error
        );


        return res.status(500).json(
            {

                success: false,

                message:
                    error.message ||
                    "Failed to complete sale"

            }
        );
    }
};

/* ============================================================================
 * MANUAL SALES: SUBMISSION, REVIEW, APPROVAL AND REJECTION
 * ============================================================================
 */

/**
 * Staff submits a historical/manual sale for owner approval.
 * This endpoint only stores the request. It does not create a Sale, SaleItem,
 * Commission, LoyaltyTransaction, stock movement or product-consumption bill.
 */
exports.submitManualSale = async (req, res) => {
    try {
        const { transactionDate, saleData } = req.body || {};

        if (
            typeof transactionDate !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(transactionDate) ||
            Number.isNaN(Date.parse(`${transactionDate}T00:00:00.000Z`))
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid transaction date in YYYY-MM-DD format is required",
            });
        }

        if (
            !saleData ||
            typeof saleData !== "object" ||
            Array.isArray(saleData) ||
            !Array.isArray(saleData.items) ||
            saleData.items.length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Manual sale data must contain at least one sale item",
            });
        }

        if (saleData.staffTips !== undefined && !Array.isArray(saleData.staffTips)) {
            return res.status(400).json({
                success: false,
                message: "Staff tips must be submitted as a list",
            });
        }

        if (Array.isArray(saleData.staffTips)) {
            const invalidTip = saleData.staffTips.some((tip) =>
                !Number.isInteger(Number(tip?.staffId)) || Number(tip.staffId) <= 0 ||
                !Number.isFinite(Number(tip?.amount)) || Number(tip.amount) <= 0 ||
                !["cash", "pos", "transfer"].includes(String(tip?.paymentMethod || "cash").toLowerCase())
            );
            if (invalidTip) {
                return res.status(400).json({
                    success: false,
                    message: "Each staff tip requires a valid staff member, amount and payment method",
                });
            }
        }

        // Do not permit the client to inject internal approval metadata.
        const safeSaleData = { ...saleData };
        delete safeSaleData.transactionDate;
        delete safeSaleData.approvalStatus;
        delete safeSaleData.status;
        delete safeSaleData.SaleId;

        const manualSale = await ManualSale.create({
            transactionDate,
            saleData: safeSaleData,
            status: "pending",
            submittedById: req.user.id,
        });

        return res.status(201).json({
            success: true,
            message: "Manual sale submitted for owner approval",
            manualSale,
        });
    } catch (error) {
        console.error("SUBMIT MANUAL SALE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to submit manual sale",
        });
    }
};

/**
 * Admin-only route should call this handler after authMiddleware and
 * authorize("admin"). Pending submissions are returned newest first.
 */
exports.getManualSales = async (req, res) => {
    try {
        const { status = "pending" } = req.query || {};

        const allowedStatuses = [
            "pending",
            "processing",
            "approved",
            "rejected"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid manual sale status",
            });
        }

        const manualSales = await ManualSale.findAll({
            where: { status },
            include: [
                {
                    association: "SubmittedBy",
                    attributes: ["id", "fullname"],
                }
            ],
            order: [["createdAt", "DESC"]],
        });

        const formattedManualSales = manualSales.map((record) => {
            const data = record.toJSON();

            return {
                ...data,
                saleData: parseManualSaleData(data.saleData),
            };
        });

        return res.status(200).json({
            success: true,
            manualSales: formattedManualSales,
        });

    } catch (error) {
        console.error("GET MANUAL SALES ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to retrieve manual sales",
        });
    }
};

/**
 * Admin-only approval. The existing createPOSSale processing logic is reused.
 * Its transaction locks the request, creates the official sale and marks the
 * request approved atomically.
 */
exports.approveManualSale = async (req, res) => {
    try {
        const manualSaleId = Number(req.params.id);

        if (!Number.isInteger(manualSaleId) || manualSaleId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid manual sale ID",
            });
        }

        // Internal context is attached to req, never read from the HTTP body.
        req._manualSaleApprovalContext = {
            manualSaleId,
            approvedById: req.user.id,
        };

        // createPOSSale owns the transaction and returns the official sale response.
        return await exports.createPOSSale(req, res);
    } catch (error) {
        console.error("APPROVE MANUAL SALE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to approve manual sale",
        });
    }
};

/**
 * Admin-only rejection. Rejected requests never enter POS sale processing.
 */
exports.rejectManualSale = async (req, res) => {
    const transaction = await sequelize.transaction();

    try {
        const manualSaleId = Number(req.params.id);
        const rejectionReason = String(req.body?.rejectionReason || "").trim();

        if (!Number.isInteger(manualSaleId) || manualSaleId <= 0) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: "Invalid manual sale ID",
            });
        }

        if (!rejectionReason) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: "A rejection reason is required",
            });
        }

        const manualSale = await ManualSale.findByPk(manualSaleId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });

        if (!manualSale) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: "Manual sale submission not found",
            });
        }

        if (manualSale.status !== "pending" || manualSale.SaleId) {
            await transaction.rollback();
            return res.status(409).json({
                success: false,
                message: `This manual sale cannot be rejected because its status is ${manualSale.status}`,
            });
        }

        manualSale.status = "rejected";
        manualSale.rejectedById = req.user.id;
        manualSale.rejectedAt = new Date();
        manualSale.rejectionReason = rejectionReason;

        await manualSale.save({ transaction });
        await transaction.commit();

        return res.status(200).json({
            success: true,
            message: "Manual sale rejected",
            manualSale,
        });
    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            console.error("REJECT MANUAL SALE ROLLBACK ERROR:", rollbackError);
        }

        console.error("REJECT MANUAL SALE ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to reject manual sale",
        });
    }
};
