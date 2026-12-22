const faceBiometricService = require("../service/faceBiometricService");

/*
 * Separate controller: do not add biometric code to the original
 * attendance controller or attendance service.
 */
exports.enrollStaffFace = async (req, res) => {
    try {
        const { staffId, descriptor } = req.body || {};
        const result = await faceBiometricService.enroll({
            staffId,
            descriptor,
        });
        return res.status(200).json({
            success: true,
            message: "Staff face enrolled successfully.",
            data: result,
        });
    } catch (error) {
        return res.status(400).json({
            success: false,
            message: error.message || "Face enrollment failed.",
        });
    }
};

exports.verifyStaffFace = async (req, res) => {
    try {
        const { staffId, descriptor, qrCode } = req.body || {};
        const result = await faceBiometricService.verify({
            staffId,
            descriptor,
            qrCode,
        });
        return res.status(200).json({
            success: true,
            message: "Face verification successful.",
            ...result,
        });
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: error.message || "Face verification failed.",
        });
    }
};
