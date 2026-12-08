const { nanoid } = require("nanoid");
const URLModel = require("../models/url");
const QRCode = require('qrcode');

async function handleGenerateNewShortURL(req, res) {
    const body = req.body;

    if (!body.url) {
        req.flash('error', 'Please enter a valid URL');
        return res.redirect('/');
    }

    // Validate URL format
    try {
        const parsed = new URL(body.url);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            req.flash('error', 'Please enter a valid URL starting with http:// or https://');
            return res.redirect('/');
        }
    } catch {
        req.flash('error', 'Please enter a valid URL');
        return res.redirect('/');
    }

    // Handle custom alias
    const customAlias = body.customAlias ? body.customAlias.trim() : '';
    let shortID;

    if (customAlias) {
        const aliasRegex = /^[a-zA-Z0-9-]{3,20}$/;
        if (!aliasRegex.test(customAlias)) {
            req.flash('error', 'Alias must be 3-20 characters, letters, numbers, or hyphens only');
            return res.redirect('/');
        }

        const existing = await URLModel.findOne({ shortId: customAlias });
        if (existing) {
            req.flash('error', 'Alias already taken');
            return res.redirect('/');
        }

        shortID = customAlias;
    } else {
        shortID = nanoid(8);
    }

    await URLModel.create({
        shortId: shortID,
        redirectURL: body.url,
        visitHistory: [],
        createdBy: req.user?._id,
    });

    req.flash('success', 'Short URL created successfully!');
    return res.redirect('/');
}

async function handleGetAnalytics(req, res) {
    const shortId = req.params.shortId;

    const result = await URLModel.findOne({ shortId });

    if (!result) return res.status(404).json({ error: 'Short URL not found' });

    return res.json({
        totalClicks: result.visitHistory.length,
        analytics: result.visitHistory,
        id: shortId,
    });
}

async function handleDeleteURL(req, res) {
    const { shortId } = req.params;
    const url = await URLModel.findOne({ shortId });
    if (!url) return res.status(404).json({ error: 'Not found' });
    if (url.createdBy?.toString() !== req.user._id.toString()) return res.status(403).json({ error: 'Forbidden' });
    await URLModel.deleteOne({ shortId });
    req.flash('success', 'URL deleted successfully');
    return res.redirect('/');
}

async function handleGetQRCode(req, res) {
    const { shortId } = req.params;
    const url = await URLModel.findOne({ shortId });
    if (!url) return res.status(404).send('Not found');
    const baseURL = process.env.BASE_URL || `http://localhost:${process.env.PORT || 8001}`;
    const shortURL = `${baseURL}/${shortId}`;
    const qrDataURL = await QRCode.toDataURL(shortURL);
    return res.json({ qr: qrDataURL });
}

module.exports = {
    handleGenerateNewShortURL,
    handleGetAnalytics,
    handleDeleteURL,
    handleGetQRCode,
};
