const requireStaffPermission = (requiredPermission) => {
    if (
        typeof requiredPermission !== "string" ||
        !requiredPermission.trim()
    ) {
        throw new Error(
            "A valid staff permission key must be provided."
        );
    }
  
    return (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication required.",
                });
            }
  
            const permissions = Array.isArray(req.user.permissions)
                ? req.user.permissions
                : [];
  
            const permissionKeys = permissions.map((permission) => {
                if (typeof permission === "string") {
                    return permission;
                }
  
                return (
                    permission?.key ||
                    permission?.name ||
                    permission?.permission ||
                    ""
                );
            });
  
            if (!permissionKeys.includes(requiredPermission)) {
                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this action.",
                    requiredPermission,
                });
            }
  
            return next();
        } catch (error) {
            console.error("STAFF PERMISSION ERROR:", error);
  
            return res.status(500).json({
                success: false,
                message: "Unable to verify staff permissions.",
            });
        }
    };
  };
  
  module.exports = requireStaffPermission;