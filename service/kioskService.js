
const {
    createAutomaticPenalty,
} = require("./staffPenaltyService");

const Attendance = require("../models/Attendance");
const StaffMovement = require("../models/StaffMovement");
const Staff = require("../models/Staff");
const User = require("../models/User");

const {
    getTodayBusinessHours,
    getCurrentMinutes,
    timeToMinutes,
} = require("../utils/businessHours");

/*
======================================================
HELPERS
======================================================
*/

/**
 * Generate today's date using Nigeria timezone.
 * Returns YYYY-MM-DD.
 *
 * This avoids invalid dates caused by getNigeriaDateParts().
 */
const getToday = (date = new Date()) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
        throw new Error("Invalid attendance date.");
    }

    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);

    const year = parts.find(part => part.type === "year")?.value;
    const month = parts.find(part => part.type === "month")?.value;
    const day = parts.find(part => part.type === "day")?.value;

    if (!year || !month || !day) {
        throw new Error("Unable to generate attendance date.");
    }

    return `${year}-${month}-${day}`;
};

const getNow = () => new Date();

const normalizeQRCode = (qrCode) => {
    if (!qrCode || typeof qrCode !== "string") {
        throw new Error("QR Code is required.");
    }

    return qrCode.trim();
};

/*
======================================================
GET STAFF BY QR CODE
======================================================
*/

const getStaffByQRCode = async (qrCode) => {
    const normalizedQRCode = normalizeQRCode(qrCode);

    const staff = await Staff.findOne({
        where: {
            qrCode: normalizedQRCode,
        },
        include: [
            {
                model: User,
                attributes: [
                    "id",
                    "fullname",
                    "email",
                    "isActive",
                ],
            },
        ],
    });

    if (!staff) {
        throw new Error("Invalid Staff Card.");
    }

    if (staff.User && staff.User.isActive === false) {
        throw new Error(
            "This staff account is disabled. Please contact management."
        );
    }

    return staff;
};

/*
======================================================
FORMAT STAFF
======================================================
*/

const formatStaff = (staff) => ({
    id: staff.id,
    fullname: staff.User?.fullname || "Unknown Staff",
    email: staff.User?.email || null,
    position: staff.position || null,
    qrCode: staff.qrCode,
});

/*
======================================================
GET TODAY'S ATTENDANCE
======================================================
*/

const getTodayAttendance = async (staffId, date = getNow()) => {
    const attendanceDate = getToday(date);

    const attendance = await Attendance.findOne({
        where: {
            StaffId: staffId,
            attendanceDate,
        },
        order: [["createdAt", "DESC"]],
    });

    // An attendance record without clock-in does not count.
    if (!attendance || !attendance.clockIn) {
        return null;
    }

    return attendance;
};

/*
======================================================
GET ACTIVE MOVEMENT
======================================================
*/

const getActiveMovement = async (staffId) => {
    return StaffMovement.findOne({
        where: {
            StaffId: staffId,
            status: "outside",
        },
        order: [["createdAt", "DESC"]],
    });
};

/*
======================================================
GET BUSINESS HOURS
======================================================
*/

const getBusinessHours = async (date = getNow()) => {
    const businessHours = await getTodayBusinessHours(date);

    if (!businessHours) {
        throw new Error(
            "Business hours have not been configured for today."
        );
    }

    if (!businessHours.isOpen) {
        throw new Error("The salon is closed today.");
    }

    const openingMinutes = timeToMinutes(
        businessHours.openingTime
    );

    const closingMinutes = timeToMinutes(
        businessHours.closingTime
    );

    const gracePeriod = Number(
        businessHours.gracePeriod ?? 15
    );

    if (
        !Number.isFinite(openingMinutes) ||
        !Number.isFinite(closingMinutes)
    ) {
        throw new Error("Invalid business opening or closing time.");
    }

    return {
        ...(businessHours.toJSON?.() ?? businessHours),
        openingMinutes,
        closingMinutes,
        gracePeriod,
    };
};

/*
======================================================
ENSURE WITHIN BUSINESS HOURS
======================================================
*/

const ensureWithinBusinessHours = (
    businessHours,
    currentMinutes
) => {
    if (currentMinutes < businessHours.openingMinutes) {
        throw new Error(
            `The salon has not opened yet. Business opens at ${businessHours.openingTime}.`
        );
    }

    if (currentMinutes >= businessHours.closingMinutes) {
        throw new Error("The business has closed for today.");
    }
};

/*
======================================================
SCAN QR CODE
======================================================
*/

exports.scanQRCode = async (qrCode) => {
    const now = getNow();

    const staff = await getStaffByQRCode(qrCode);

    const attendance = await getTodayAttendance(
        staff.id,
        now
    );

    const movement = await getActiveMovement(staff.id);

    const businessHours = await getBusinessHours(now);

    const currentMinutes = getCurrentMinutes(now);

    let nextAction;

    // Staff has not clocked in today.
    if (!attendance) {
        if (currentMinutes < businessHours.openingMinutes) {
            throw new Error(
                `The salon has not opened yet. Business opens at ${businessHours.openingTime}.`
            );
        }

        if (currentMinutes >= businessHours.closingMinutes) {
            throw new Error("The business has closed for today.");
        }

        nextAction = "clockin";
    }

    // Staff is currently outside.
    // Allow return even after closing.
    else if (movement) {
        nextAction = "return";
    }

    // Staff has completed attendance.
    else if (attendance.clockOut) {
        nextAction = "completed";
    }

    // Closing time has been reached.
    else if (currentMinutes >= businessHours.closingMinutes) {
        nextAction = "clockout";
    }

    // Staff is currently working.
    else {
        nextAction = "goout";
    }

    return {
        staff: formatStaff(staff),
        attendance,
        movement,
        nextAction,
        businessHours: {
            openingTime: businessHours.openingTime,
            closingTime: businessHours.closingTime,
            gracePeriod: businessHours.gracePeriod,
        },
    };
};

/*
======================================================
CLOCK IN
======================================================
*/

exports.clockIn = async (qrCode) => {
    const now = getNow();

    const staff = await getStaffByQRCode(qrCode);

    // Generate and validate the Nigeria attendance date.
    const attendanceDate = getToday(now);

    const existingAttendance = await getTodayAttendance(
        staff.id,
        now
    );

    if (existingAttendance) {
        throw new Error("You have already clocked in today.");
    }

    const businessHours = await getBusinessHours(now);

    const currentMinutes = getCurrentMinutes(now);

    // Clock-in must happen within configured business hours.
    ensureWithinBusinessHours(
        businessHours,
        currentMinutes
    );

    const lateMinutes = Math.max(
        0,
        currentMinutes -
            (
                businessHours.openingMinutes +
                businessHours.gracePeriod
            )
    );

    const isLate = lateMinutes > 0;

    const attendanceStatus = isLate
        ? "late"
        : "present";

    const newAttendance = await Attendance.create({
        StaffId: staff.id,

        attendanceDate,
        clockIn: now,

        workingHours: 0,
        status: attendanceStatus,
        overtime: 0,

        lateMinutes,
        isLate,

        absent: false,

        clockInDevice: "kiosk",

        penaltyApplied: false,
        penaltyType: "none",
        penaltyRate: 0,
        penaltyAmount: 0,

        earlyClockOut: false,
    });

    // Preserve automatic late-penalty behaviour.
    if (isLate) {
        await createAutomaticPenalty({
            StaffId: staff.id,
            AttendanceId: newAttendance.id,
            penaltyType: "late",
            reason: `Late clock-in by ${lateMinutes} minutes`,
            penaltyDate: now,
        });
    }

    return {
        staff: formatStaff(staff),
        attendance: newAttendance,
        message: isLate
            ? `Clock-in successful. You are ${lateMinutes} minutes late.`
            : "Clock-in successful.",
    };
};

/*
======================================================
GO OUT
======================================================
*/

exports.goOut = async ({
    qrCode,
    reason,
    expectedReturn,
}) => {
    const now = getNow();

    const staff = await getStaffByQRCode(qrCode);

    if (!reason) {
        throw new Error(
            "Please select a reason for going out."
        );
    }

    const validReasons = [
        "restroom",
        "buy_material",
        "bank",
        "lunch",
        "official",
        "personal",
    ];

    if (!validReasons.includes(reason)) {
        throw new Error("Invalid movement reason.");
    }

    const attendance = await getTodayAttendance(
        staff.id,
        now
    );

    if (!attendance) {
        throw new Error("Please clock in before going out.");
    }

    if (attendance.clockOut) {
        throw new Error("You have already clocked out today.");
    }

    const activeMovement = await getActiveMovement(
        staff.id
    );

    if (activeMovement) {
        throw new Error("You are already outside.");
    }

    // Do not start a movement outside business hours.
    const businessHours = await getBusinessHours(now);

    ensureWithinBusinessHours(
        businessHours,
        getCurrentMinutes(now)
    );

    let parsedExpectedReturn = null;

    if (
        expectedReturn !== undefined &&
        expectedReturn !== null &&
        expectedReturn !== ""
    ) {
        parsedExpectedReturn = Number(expectedReturn);

        if (
            !Number.isInteger(parsedExpectedReturn) ||
            parsedExpectedReturn < 1
        ) {
            throw new Error(
                "Expected return must be a valid number of minutes."
            );
        }
    }

    const movement = await StaffMovement.create({
        StaffId: staff.id,

        reason,
        expectedReturn: parsedExpectedReturn,

        timeOut: now,
        status: "outside",

        overStayed: false,
        overStayMinutes: 0,

        penaltyApplied: false,
        penaltyAmount: 0,
    });

    return {
        staff: formatStaff(staff),
        movement,
        message: "Movement recorded successfully.",
    };
};

/*
======================================================
RETURN BACK
======================================================
*/

exports.returnBack = async (qrCode) => {
    const now = getNow();

    const staff = await getStaffByQRCode(qrCode);

    const attendance = await getTodayAttendance(
        staff.id,
        now
    );

    if (!attendance) {
        throw new Error("You have not clocked in today.");
    }

    if (attendance.clockOut) {
        throw new Error("You have already clocked out today.");
    }

    const movement = await getActiveMovement(
        staff.id
    );

    if (!movement) {
        throw new Error("No active movement found.");
    }

    const timeOutDate = new Date(movement.timeOut);

    if (Number.isNaN(timeOutDate.getTime())) {
        throw new Error("Invalid movement timeout date.");
    }

    const duration = Math.max(
        0,
        Math.round(
            (now.getTime() - timeOutDate.getTime()) / 60000
        )
    );

    let overStayed = false;
    let overStayMinutes = 0;

    if (
        movement.expectedReturn &&
        duration > Number(movement.expectedReturn)
    ) {
        overStayed = true;

        overStayMinutes =
            duration - Number(movement.expectedReturn);
    }

    movement.timeIn = now;
    movement.duration = duration;
    movement.overStayed = overStayed;
    movement.overStayMinutes = overStayMinutes;
    movement.status = "returned";

    await movement.save();

    return {
        staff: formatStaff(staff),
        movement,
        message: overStayed
            ? `Welcome back. You overstayed by ${overStayMinutes} minutes.`
            : "Welcome back.",
    };
};

/*
======================================================
CLOCK OUT
======================================================
*/

exports.clockOut = async (qrCode) => {
    const now = getNow();

    const staff = await getStaffByQRCode(qrCode);

    const attendance = await getTodayAttendance(
        staff.id,
        now
    );

    if (!attendance) {
        throw new Error("Please clock in first.");
    }

    if (attendance.clockOut) {
        throw new Error("You have already clocked out today.");
    }

    if (!attendance.clockIn) {
        throw new Error("Clock-in time was not found.");
    }

    const activeMovement = await getActiveMovement(
        staff.id
    );

    if (activeMovement) {
        throw new Error(
            "Please return before clocking out."
        );
    }

    const clockInDate = new Date(attendance.clockIn);

    if (Number.isNaN(clockInDate.getTime())) {
        throw new Error("Invalid clock-in time.");
    }

    // Allow clock-out after closing time.
    const totalMinutes = Math.max(
        0,
        Math.round(
            (now.getTime() - clockInDate.getTime()) / 60000
        )
    );

    const workingHours = Number(
        (totalMinutes / 60).toFixed(2)
    );

    // Use configured daily schedule where available.
    // Retain the 8-hour fallback for overtime calculation.
    const configuredHours = await getTodayBusinessHours(now);

    const configuredOpening = configuredHours?.openingTime
        ? timeToMinutes(configuredHours.openingTime)
        : null;

    const configuredClosing = configuredHours?.closingTime
        ? timeToMinutes(configuredHours.closingTime)
        : null;

    const standardHours =
        configuredHours?.workingHours ||
        (
            configuredOpening !== null &&
            configuredClosing !== null &&
            configuredClosing > configuredOpening
                ? (
                    configuredClosing - configuredOpening
                ) / 60
                : 8
        );

    const overtime = Math.max(
        0,
        Number(
            (
                workingHours -
                Number(standardHours)
            ).toFixed(2)
        )
    );

    attendance.clockOut = now;
    attendance.clockOutDevice = "kiosk";
    attendance.workingHours = workingHours;
    attendance.overtime = overtime;

    await attendance.save();

    return {
        staff: formatStaff(staff),
        attendance,
        message: "Clock-out successful.",
    };
};
