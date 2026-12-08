const express = require("express");
const {
    handleGenerateNewShortURL,
    handleGetAnalytics,
    handleDeleteURL,
    handleGetQRCode,
} = require("../controllers/url");
const { restrictToLoggedInUserOnly } = require("../middlewares/auth");

const router = express.Router();

router.post("/", restrictToLoggedInUserOnly, handleGenerateNewShortURL);

router.get("/analytics/:shortId", handleGetAnalytics);

router.post("/:shortId/delete", restrictToLoggedInUserOnly, handleDeleteURL);

router.get("/qr/:shortId", handleGetQRCode);

module.exports = router;
