const User = require("../../models/User");
const bcrypt = require("bcrypt");
const generateToken = require("../../utils/jwt");

const register = async (req, res) => {
    try {
        const {
            fullname,
            email,
            phone,
            password,
            role
        } = req.body;

        if (!fullname || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Full name, email and password are required"
            });
        }

        const existingUser = await User.findOne({
            where: { email }
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "Email already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await User.create({
            fullname,
            email,
            phone,
            password: hashedPassword,
            role: role || "admin"
        });

        const token = generateToken(user);

        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            token,
            user: {
                id: user.id,
                fullname: user.fullname,
                email: user.email,
                phone: user.phone,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Registration failed",
            error: error.message
        });
    }
};

module.exports = register;