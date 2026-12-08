const express = require("express");
const { handleUserSignup, handleUserLogin } = require("../controllers/user");
const { loginLimiter } = require("../middlewares/rateLimiter");

const router = express.Router();

router.post("/signup", handleUserSignup);
router.post("/login", loginLimiter, handleUserLogin);
router.get("/logout", (req, res) => {
    res.clearCookie('token');
    return res.redirect('/');
});

module.exports = router;
