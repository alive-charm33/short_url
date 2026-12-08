const express = require("express");
const URL = require("../models/url");

const router = express.Router();

router.get("/", async (req, res) => {
    if (!req.user) return res.redirect('/login');

    const allUrls = await URL.find({ createdBy: req.user._id });

    return res.render("home", {
        urls: allUrls,
        user: req.user,
    });
});

router.get("/signup", (req, res) => {
    return res.render("signup", {
        user: req.user || null,
        error: req.query.error || null,
    });
});

module.exports = router;
