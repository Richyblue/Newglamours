const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const sequelize = require('../config/db')

const User = require('../models/User')
const QRCode = require('qrcode')
const Staff = require('../models/Staff')


// Generate unique Staff QR token
const generateStaffQRCode = () => {
  return `PS-${crypto.randomBytes(12).toString('hex').toUpperCase()}`
}


exports.createStaff = async (req, res) => {
  const transaction = await sequelize.transaction()

  try {
    const {
      fullname,
      email,
      phone,
      password,
      role,
      position,
      salary,
      employmentType,
      hmoProvider,
      hmoNumber,
      commissionRate,
      commissionCycle,
    } = req.body


    // Validate required fields
    if (
      !fullname ||
      !email ||
      !password ||
      !role
    ) {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message:
          'Fullname, email, password and role are required',
      })
    }


    // Check existing user
    const existingUser = await User.findOne({
      where: {
        email,
      },
      transaction,
    })

    console.log('Existing User:', existingUser)


    if (existingUser) {
      await transaction.rollback()

      return res.status(400).json({
        success: false,
        message:
          'Email already exists',
      })
    }


    // Hash password
    const hashedPassword = await bcrypt.hash(
      password,
      10,
    )


    // Create User
    const user = await User.create(
      {
        fullname,
        email,
        phone,
        password: hashedPassword,
        role,
      },
      {
        transaction,
      },
    )


    // Generate unique QR code
    const qrCode = generateStaffQRCode()


    // Create Staff
    const staff = await Staff.create(
      {
        UserId: user.id,

        position,

        salary:
          employmentType === 'salary'
            ? Number(salary)
            : employmentType === 'salary_and_commission'
              ? Number(salary)
              : null,

        employmentType,

        hmoProvider:
          hmoProvider?.trim() || null,

        hmoNumber:
          hmoNumber?.trim() || null,

        // Default 40% commission
commissionRate:
employmentType === 'commission' ||
employmentType === 'salary_and_commission'
  ? 40
  : 0,

        // Fixed commission cycle
        commissionCycle:
          employmentType === 'commission' ||
          employmentType === 'salary_and_commission'
            ? 'weekly'
            : null,

        // Staff QR code
        qrCode,
      },
      {
        transaction,
      },
    )


    // Commit transaction
    await transaction.commit()


    return res.status(201).json({
      success: true,

      message:
        'Staff created successfully',

      user: {
        id: user.id,
        fullname: user.fullname,
        email: user.email,
        role: user.role,
      },

      staff,

      // Return QR code to frontend
      qrCode,
    })


  } catch (error) {

    await transaction.rollback()

    console.error(
      'CREATE STAFF ERROR:',
      error,
    )

    return res.status(500).json({
      success: false,
      message:
        error.message,
    })
  }
}

exports.getStaff = async (
  req,
  res,
) => {
  try {
    const staffs =
      await Staff.findAll({
        include: [
          {
            model: User,
            attributes: [
              'id',
              'fullname',
              'email',
              'phone',
              'role',
              'isActive',
            ],
          },
        ],
      })

    return res.status(200).json({
      success: true,
      staffs,
    })
  } catch (error) {
    console.error(error)

    return res.status(500).json({
      success: false,
      message:
        error.message,
    })
  }
}


exports.getSingleStaff = async (req, res) => {
  try {
    const staff = await Staff.findByPk(req.params.id, {
      include: [
        {
          model: User,
          attributes: [
            'id',
            'fullname',
            'email',
            'phone',
            'role',
          ],
        },
      ],
    })

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found',
      })
    }

    return res.json({
      success: true,
      staff,
    })
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    })
  }
}


exports.updateStaff = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { id } = req.params;

    const {
      fullname,
      email,
      phone,
      role,
      password,
      position,
      salary,
      employmentType,
      commissionRate,
      commissionCycle,
      hmoProvider,
      hmoNumber,
    } = req.body;

    const staff = await Staff.findByPk(id, {
      include: [User],
      transaction,
    });

    if (!staff) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Staff not found",
      });
    }

    const user = staff.User;

    // Prevent duplicate emails
    const existingUser = await User.findOne({
      where: { email },
      transaction,
    });

    if (existingUser && existingUser.id !== user.id) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Email already exists",
      });
    }

    user.fullname = fullname;
    user.email = email;
    user.phone = phone;
    user.role = role;

    if (password && password.trim() !== "") {
      user.password = await bcrypt.hash(password, 10);
    }

    await user.save({ transaction });

    staff.position = position;
    staff.salary = salary;
    staff.employmentType = employmentType;
    staff.commissionRate = commissionRate;
    staff.commissionCycle = commissionCycle;
    staff.hmoProvider = hmoProvider;
    staff.hmoNumber = hmoNumber;

    await staff.save({ transaction });

    await transaction.commit();

    return res.json({
      success: true,
      message: "Staff updated successfully",
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


exports.updateStaffStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    const staff = await Staff.findByPk(id, {
      include: [User],
    });

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: "Staff not found",
      });
    }

    staff.User.isActive = isActive;

    await staff.User.save();

    return res.status(200).json({
      success: true,
      message: isActive
        ? "Staff activated successfully."
        : "Staff deactivated successfully.",
      staff,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};





exports.getStaffQRCode = async (req, res) => {
  try {
    const { id } = req.params

    const staff = await Staff.findByPk(id)

    if (!staff) {
      return res.status(404).json({
        success: false,
        message: 'Staff not found',
      })
    }

    if (!staff.qrCode) {
      return res.status(400).json({
        success: false,
        message: 'Staff QR code has not been generated',
      })
    }

    const qrImage = await QRCode.toDataURL(
      staff.qrCode,
      {
        width: 500,
        margin: 2,
      },
    )

    return res.status(200).json({
      success: true,
      qrCode: staff.qrCode,
      qrImage,
    })

  } catch (error) {

    console.error(
      'GENERATE STAFF QR ERROR:',
      error,
    )

    return res.status(500).json({
      success: false,
      message: error.message,
    })
  }
}
