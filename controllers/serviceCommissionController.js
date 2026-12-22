const { ServiceCommission, Service } = require('../models')

// ==========================================
// GET ALL COMMISSION SETTINGS
// ==========================================

exports.getServiceCommissions = async (req, res) => {
  try {
    const commissions = await ServiceCommission.findAll({
      include: [
        {
          model: Service,
          as: 'Service',
        },
      ],
      order: [['createdAt', 'DESC']],
    })

    return res.status(200).json({
      success: true,
      data: commissions,
    })
  } catch (error) {
    console.error('Get service commissions error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch service commission settings',
      error: error.message,
    })
  }
}

// ==========================================
// GET COMMISSION FOR ONE SERVICE
// ==========================================

exports.getServiceCommission = async (req, res) => {
  try {
    const { serviceId } = req.params

    const commission = await ServiceCommission.findOne({
      where: {
        service_id: serviceId,
      },
      include: [
        {
          model: Service,
          as: 'Service',
        },
      ],
    })

    if (!commission) {
      return res.status(404).json({
        success: false,
        message: 'No custom commission found for this service',
      })
    }

    return res.status(200).json({
      success: true,
      data: commission,
    })
  } catch (error) {
    console.error('Get service commission error:', error)

    return res.status(500).json({
      success: false,
      message: 'Failed to fetch service commission',
      error: error.message,
    })
  }
}

// ==========================================
// CREATE OR UPDATE SERVICE COMMISSION
// ==========================================

exports.createOrUpdateServiceCommission = async (req, res) => {
  try {
    const {
      service_id,
      in_salon_staff_percentage,
      home_service_staff_percentage,
      is_active = true,
    } = req.body

    // ==========================================
    // VALIDATE SERVICE
    // ==========================================

    if (!service_id) {
      return res.status(400).json({
        success: false,
        message: 'Service is required',
      })
    }

    // ==========================================
    // VALIDATE IN-SALON PERCENTAGE
    // ==========================================

    if (
      in_salon_staff_percentage === undefined ||
      in_salon_staff_percentage === null ||
      in_salon_staff_percentage === ''
    ) {
      return res.status(400).json({
        success: false,
        message: 'In-salon staff percentage is required',
      })
    }

    const inSalonStaffPercentage = Number(
      in_salon_staff_percentage,
    )

    if (
      Number.isNaN(inSalonStaffPercentage) ||
      inSalonStaffPercentage < 0 ||
      inSalonStaffPercentage > 100
    ) {
      return res.status(400).json({
        success: false,
        message:
          'In-salon staff percentage must be between 0 and 100',
      })
    }

    // ==========================================
    // VALIDATE HOME-SERVICE PERCENTAGE
    // ==========================================

    if (
      home_service_staff_percentage === undefined ||
      home_service_staff_percentage === null ||
      home_service_staff_percentage === ''
    ) {
      return res.status(400).json({
        success: false,
        message: 'Home-service staff percentage is required',
      })
    }

    const homeServiceStaffPercentage = Number(
      home_service_staff_percentage,
    )

    if (
      Number.isNaN(homeServiceStaffPercentage) ||
      homeServiceStaffPercentage < 0 ||
      homeServiceStaffPercentage > 100
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Home-service staff percentage must be between 0 and 100',
      })
    }

    // ==========================================
    // CHECK SERVICE EXISTS
    // ==========================================

    const service = await Service.findByPk(service_id)

    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found',
      })
    }

    // ==========================================
    // AUTOMATICALLY CALCULATE OWNER %
    // ==========================================

    const inSalonOwnerPercentage =
      100 - inSalonStaffPercentage

    const homeServiceOwnerPercentage =
      100 - homeServiceStaffPercentage

    // ==========================================
    // FIND EXISTING SETTING
    // ==========================================

    let commission = await ServiceCommission.findOne({
      where: {
        service_id,
      },
    })

    // ==========================================
    // UPDATE EXISTING
    // ==========================================

    if (commission) {
      await commission.update({
        in_salon_staff_percentage:
          inSalonStaffPercentage,

        in_salon_owner_percentage:
          inSalonOwnerPercentage,

        home_service_staff_percentage:
          homeServiceStaffPercentage,

        home_service_owner_percentage:
          homeServiceOwnerPercentage,

        is_active,
      })

      // Fetch again with Service included
      const updatedCommission =
        await ServiceCommission.findByPk(
          commission.id,
          {
            include: [
              {
                model: Service,
                as: 'Service',
              },
            ],
          },
        )

      return res.status(200).json({
        success: true,
        message: 'Service commission updated successfully',
        data: updatedCommission,
      })
    }

    // ==========================================
    // CREATE NEW
    // ==========================================

    commission = await ServiceCommission.create({
      service_id,

      in_salon_staff_percentage:
        inSalonStaffPercentage,

      in_salon_owner_percentage:
        inSalonOwnerPercentage,

      home_service_staff_percentage:
        homeServiceStaffPercentage,

      home_service_owner_percentage:
        homeServiceOwnerPercentage,

      is_active,
    })

    // ==========================================
    // FETCH WITH SERVICE
    // ==========================================

    const result = await ServiceCommission.findByPk(
      commission.id,
      {
        include: [
          {
            model: Service,
            as: 'Service',
          },
        ],
      },
    )

    return res.status(201).json({
      success: true,
      message: 'Service commission created successfully',
      data: result,
    })
  } catch (error) {
    console.error(
      'Create/update service commission error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to save service commission',
      error: error.message,
    })
  }
}

// ==========================================
// DELETE SERVICE COMMISSION
// ==========================================

exports.deleteServiceCommission = async (req, res) => {
  try {
    const { serviceId } = req.params

    const commission = await ServiceCommission.findOne({
      where: {
        service_id: serviceId,
      },
    })

    if (!commission) {
      return res.status(404).json({
        success: false,
        message: 'Service commission not found',
      })
    }

    await commission.destroy()

    return res.status(200).json({
      success: true,
      message: 'Custom commission removed successfully',
    })
  } catch (error) {
    console.error(
      'Delete service commission error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to delete service commission',
      error: error.message,
    })
  }
}

// ==========================================
// TOGGLE COMMISSION
// ==========================================

exports.toggleServiceCommission = async (req, res) => {
  try {
    const { serviceId } = req.params

    const commission = await ServiceCommission.findOne({
      where: {
        service_id: serviceId,
      },
    })

    if (!commission) {
      return res.status(404).json({
        success: false,
        message: 'Service commission not found',
      })
    }

    commission.is_active = !commission.is_active

    await commission.save()

    return res.status(200).json({
      success: true,
      message: commission.is_active
        ? 'Custom commission enabled'
        : 'Custom commission disabled',
      data: commission,
    })
  } catch (error) {
    console.error(
      'Toggle service commission error:',
      error,
    )

    return res.status(500).json({
      success: false,
      message: 'Failed to toggle service commission',
      error: error.message,
    })
  }
}