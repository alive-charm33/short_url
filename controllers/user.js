const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require("../models/user");

async function handleUserSignup(req, res) {
    const { name, email, password } = req.body;

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        await User.create({
            name,
            email,
            password: hashedPassword,
        });

        return res.redirect("/");
    } catch (error) {
        if (error.code === 11000) {
            return res.redirect('/signup?error=User+already+exists');
        }
        throw error;
    }
}

async function handleUserLogin(req, res) {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) return res.redirect('/login?error=Invalid+credentials');

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.redirect('/login?error=Invalid+credentials');

        const token = jwt.sign(
            { _id: user._id, name: user.name, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.cookie('token', token, { httpOnly: true });
        return res.redirect('/');
    } catch (error) {
        return res.redirect('/login?error=Invalid+credentials');
    }
}

module.exports = {
    handleUserSignup,
    handleUserLogin,
};
