
const crypto = require('crypto');
const { Op } = require('sequelize');

const Staff = require('../models/Staff');
const FaceVerificationToken = require('../models/FaceVerificationToken');

// Face matching configuration
const THRESHOLD = Number(process.env.FACE_MATCH_THRESHOLD || 0.48);
const TOKEN_TTL_SECONDS = 90;

/* =========================================================
   ENCRYPTION
========================================================= */

function encryptionKey() {
  const raw = process.env.FACE_DATA_ENCRYPTION_KEY;

  if (!raw) {
    throw new Error(
      'FACE_DATA_ENCRYPTION_KEY is not configured.'
    );
  }

  const key = Buffer.from(raw, 'base64');

  if (key.length !== 32) {
    throw new Error(
      'FACE_DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.'
    );
  }

  return key;
}

function encryptTemplate(descriptor) {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    encryptionKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(
      JSON.stringify(descriptor),
      'utf8'
    ),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return [
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join('.');
}

function decryptTemplate(value) {
  const parts = String(value || '').split('.');

  if (parts.length !== 3) {
    throw new Error('Stored face template is invalid.');
  }

  const [ivB64, tagB64, dataB64] = parts;

  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Stored face template is invalid.');
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    encryptionKey(),
    Buffer.from(ivB64, 'base64')
  );

  decipher.setAuthTag(
    Buffer.from(tagB64, 'base64')
  );

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString('utf8'));
}

/* =========================================================
   VALIDATION
========================================================= */

function validateDescriptor(value) {
  if (
    !Array.isArray(value) ||
    value.length !== 128 ||
    !value.every(
      number =>
        typeof number === 'number' &&
        Number.isFinite(number)
    )
  ) {
    throw new Error(
      'A valid 128-value face descriptor is required.'
    );
  }

  return value;
}

function validateStaffId(staffId) {
  if (
    staffId === undefined ||
    staffId === null ||
    String(staffId).trim() === ''
  ) {
    throw new Error('Staff ID is required.');
  }

  return staffId;
}

/* =========================================================
   HASHING AND FACE MATCHING
========================================================= */

function hash(value) {
  return crypto
    .createHash('sha256')
    .update(String(value))
    .digest('hex');
}

function distance(a, b) {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length !== 128 ||
    b.length !== 128
  ) {
    throw new Error('Invalid face template.');
  }

  return Math.sqrt(
    a.reduce((sum, value, index) => {
      return sum + ((value - b[index]) ** 2);
    }, 0)
  );
}

/* =========================================================
   ENROLL STAFF FACE
========================================================= */

exports.enroll = async ({ staffId, descriptor }) => {
  const startedAt = Date.now();

  try {
    console.log('[FACE ENROLL] Started:', {
      staffId,
      time: new Date().toISOString(),
    });

    validateStaffId(staffId);

    // Validate descriptor before database operations
    const safeDescriptor = validateDescriptor(descriptor);

    console.log('[FACE ENROLL] Descriptor validated.');

    // Encrypt biometric template
    const encryptedTemplate = encryptTemplate(
      safeDescriptor
    );

    console.log('[FACE ENROLL] Template encrypted.');

    // Find staff record
    const lookupStarted = Date.now();

    const staff = await Staff.findByPk(staffId);

    console.log('[FACE ENROLL] Staff lookup completed:', {
      durationMs: Date.now() - lookupStarted,
      found: !!staff,
    });

    if (!staff) {
      throw new Error('Staff record not found.');
    }

    // Update biometric fields
    staff.faceTemplateEncrypted = encryptedTemplate;
    staff.faceEnrollmentStatus = 'enrolled';
    staff.faceEnrolledAt = new Date();

    // Save staff record
    const saveStarted = Date.now();

    await staff.save();

    console.log('[FACE ENROLL] Staff saved:', {
      durationMs: Date.now() - saveStarted,
      totalDurationMs: Date.now() - startedAt,
    });

    return {
      staffId: staff.id,
      faceEnrollmentStatus: staff.faceEnrollmentStatus,
      faceEnrolledAt: staff.faceEnrolledAt,
    };

  } catch (error) {
    console.error('[FACE ENROLL] Failed:', {
      staffId,
      message: error.message,
      durationMs: Date.now() - startedAt,
    });

    throw error;
  }
};

/* =========================================================
   VERIFY STAFF FACE
========================================================= */

exports.verify = async ({ staffId, descriptor, qrCode }) => {
  const startedAt = Date.now();

  try {
    console.log('[FACE VERIFY] Started:', {
      staffId,
      time: new Date().toISOString(),
    });

    validateStaffId(staffId);

    if (!qrCode || !String(qrCode).trim()) {
      throw new Error('Staff QR code is required.');
    }

    const safeDescriptor = validateDescriptor(descriptor);

    // Find staff record
    const staff = await Staff.findByPk(staffId);

    if (
      !staff ||
      !staff.qrCode ||
      staff.qrCode !== String(qrCode).trim()
    ) {
      throw new Error(
        'Staff QR identity could not be confirmed.'
      );
    }

    // Confirm enrollment
    if (
      staff.faceEnrollmentStatus !== 'enrolled' ||
      !staff.faceTemplateEncrypted
    ) {
      throw new Error(
        'Face enrollment is required. Please contact management.'
      );
    }

    // Decrypt stored face template
    const storedDescriptor = decryptTemplate(
      staff.faceTemplateEncrypted
    );

    // Compare descriptors
    const score = distance(
      safeDescriptor,
      storedDescriptor
    );

    console.log('[FACE VERIFY] Match score:', score);

    if (score > THRESHOLD) {
      throw new Error(
        'Face verification failed. Please try again or contact management.'
      );
    }

    // Generate one-time verification token
    const token = crypto
      .randomBytes(32)
      .toString('hex');

    await FaceVerificationToken.create({
      staffId: staff.id,
      tokenHash: hash(token),
      qrCodeHash: hash(staff.qrCode),
      expiresAt: new Date(
        Date.now() + TOKEN_TTL_SECONDS * 1000
      ),
    });

    console.log('[FACE VERIFY] Successful:', {
      staffId: staff.id,
      durationMs: Date.now() - startedAt,
    });

    return {
      verificationToken: token,
      expiresIn: TOKEN_TTL_SECONDS,
    };

  } catch (error) {
    console.error('[FACE VERIFY] Failed:', {
      staffId,
      message: error.message,
      durationMs: Date.now() - startedAt,
    });

    throw error;
  }
};

/* =========================================================
   CONSUME VERIFICATION TOKEN
========================================================= */

exports.consumeToken = async ({ token, qrCode }) => {
  if (!token || !qrCode) {
    throw new Error(
      'Face verification is required before attendance.'
    );
  }

  const tokenHash = hash(token);
  const qrCodeHash = hash(String(qrCode).trim());
  const now = new Date();

  // Find valid, unused token
  const row = await FaceVerificationToken.findOne({
    where: {
      tokenHash,
      qrCodeHash,
      usedAt: null,
      expiresAt: {
        [Op.gt]: now,
      },
    },
  });

  if (!row) {
    throw new Error(
      'Face verification expired or invalid. Please scan your QR card again.'
    );
  }

  // Atomically mark token as used
  const [updated] = await FaceVerificationToken.update(
    {
      usedAt: now,
    },
    {
      where: {
        id: row.id,
        usedAt: null,
        expiresAt: {
          [Op.gt]: now,
        },
      },
    }
  );

  if (updated !== 1) {
    throw new Error(
      'Face verification token has already been used. Please scan again.'
    );
  }

  return row.staffId;
};
