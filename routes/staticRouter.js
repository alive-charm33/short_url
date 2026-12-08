const express = require("express");
const URL = require("../models/url");

const router = express.Router();

router.get("/", async (req, res) => {
    const allUrls = req.user
        ? await URL.find({ createdBy: req.user._id })
        : await URL.find({});

    return res.render("home", {
        urls: allUrls,
        user: req.user || null,
    });
});

router.get("/signup", (req, res) => {
    return res.render("signup", {
        user: req.user || null,
        error: req.query.error || null,
    });
});

module.exports = router;
