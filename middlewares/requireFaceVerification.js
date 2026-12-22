const faceBiometricService = require("../service/faceBiometricService");

/*
 * Add this middleware before the original attendance controller handlers.
 * It consumes a short-lived, one-time token created by successful face
 * verification. It does not call or modify kioskService.
 */
module.exports = async (req, res, next) => {
    try {
        await faceBiometricService.consumeToken({
            token: req.body?.verificationToken,
            qrCode: req.body?.qrCode,
        });
        return next();
    } catch (error) {
        return res.status(403).json({
            success: false,
            message: error.message || "Face verification is required.",
        });
    }
};
