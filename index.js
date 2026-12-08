const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");

const { connectToMongoDB } = require("./connect");
const urlRoute = require("./routes/url");
const staticRoute = require("./routes/staticRouter");
const { checkForAuthenticationCookie } = require("./middlewares/auth");

const userRoute = require('./routes/user');

const URL = require("./models/url");

const app = express();
const PORT = 8001;

// MongoDB Connection
connectToMongoDB("mongodb://localhost:27017/short_url")
    .then(() => console.log("MongoDB Connected"))
    .catch((err) => console.log(err));

// View Engine
app.set("view engine", "ejs");
app.set("views", path.resolve("./views"));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(checkForAuthenticationCookie('token'));

// Login route
app.get('/login', (req, res) => res.render('login', { error: req.query.error || null }));

// Routes
app.use("/", staticRoute);
app.use("/url", urlRoute);
app.use("/user", userRoute);

// Redirect Route
app.get("/:shortId", async (req, res) => {
    try {
        const { shortId } = req.params;

        const entry = await URL.findOneAndUpdate(
            { shortId },
            {
                $push: {
                    visitHistory: {
                        timestamp: Date.now(),
                    },
                },
            },
            { new: true }
        );

        if (!entry) {
            return res.status(404).send("Short URL Not Found");
        }

        return res.redirect(entry.redirectURL);
    } catch (err) {
        console.error(err);
        return res.status(500).send("Internal Server Error");
    }
});

app.listen(PORT, () => {
    console.log(`Server started at PORT ${PORT}`);
});