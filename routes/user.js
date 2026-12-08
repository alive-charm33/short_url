const express = require("express");
const { handleUserSignup, handleUserLogin } = require("../controllers/user");

const router = express.Router();

router.post("/signup", handleUserSignup);
router.post("/login", handleUserLogin);
router.get("/logout", (req, res) => {
    res.clearCookie('token');
    return res.redirect('/');
});

module.exports = router;
