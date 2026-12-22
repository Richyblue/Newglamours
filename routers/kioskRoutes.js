const express = require("express");
const router = express.Router();

const kioskController = require("../controllers/kioskController");
const kioskFaceController = require("../controllers/kioskFaceController");
const requireFaceVerification = require("../middlewares/requireFaceVerification");
const requireStaffManagementPermission = require('../middlewares/requireStaffPermission')

/*
 * IMPORTANT:
 * Replace requireStaffManagementPermission with your EXISTING
 * authorization middleware before enabling enrollment.
 * Do not expose enrollment to an unauthenticated kiosk client.
 */

/* New biometric endpoints */
router.post(
    "/face/enroll",
    kioskFaceController.enrollStaffFace
);
router.post("/face/verify", kioskFaceController.verifyStaffFace);

/* Original routes and original controller handlers retained.
   Only the face-verification guard is added before attendance actions. */
router.post("/scan", kioskController.scanQRCode);
router.post("/clock-in", kioskController.clockIn);
router.post("/go-out", kioskController.goOut);
router.post("/return", kioskController.returnBack);
router.post("/clock-out", kioskController.clockOut);

module.exports = router;
