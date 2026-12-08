const bcrypt = require('bcryptjs');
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

        req.flash('success', 'Account created! Please log in.');
        return res.redirect('/login');
    } catch (error) {
        if (error.code === 11000) {
            req.flash('error', 'User already exists');
            return res.redirect('/signup');
        }
        console.error('Signup error:', error);
        req.flash('error', 'Something went wrong. Please try again.');
        return res.redirect('/signup');
    }
}

async function handleUserLogin(req, res) {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) {
            req.flash('error', 'Invalid email or password');
            return res.redirect('/login');
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            req.flash('error', 'Invalid email or password');
            return res.redirect('/login');
        }

        const token = jwt.sign(
            { _id: user._id, name: user.name, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.cookie('token', token, { httpOnly: true });
        req.flash('success', 'Welcome back!');
        return res.redirect('/');
    } catch (error) {
        req.flash('error', 'Invalid email or password');
        return res.redirect('/login');
    }
}

module.exports = {
    handleUserSignup,
    handleUserLogin,
};
