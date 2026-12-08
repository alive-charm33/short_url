const express = require("express");
const {
    handleGenerateNewShortURL,
    handleGetAnalytics,
} = require("../controllers/url");
const { restrictToLoggedInUserOnly } = require("../middlewares/auth");

const router = express.Router();

router.post("/", restrictToLoggedInUserOnly, handleGenerateNewShortURL);

router.get("/analytics/:shortId", handleGetAnalytics);

module.exports = router;
