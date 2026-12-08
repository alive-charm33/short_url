require('dotenv').config();
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const flash = require("connect-flash");

const { connectToMongoDB } = require("./connect");
const urlRoute = require("./routes/url");
const staticRoute = require("./routes/staticRouter");
const { checkForAuthenticationCookie } = require("./middlewares/auth");

const userRoute = require('./routes/user');

const URL = require("./models/url");

const app = express();

// MongoDB Connection
connectToMongoDB(process.env.MONGO_URI)
    .then(() => console.log("MongoDB Connected"))
    .catch((err) => console.log(err));

// View Engine
app.set("view engine", "ejs");
app.set("views", path.resolve("./views"));

// Middleware
app.set('trust proxy', 1);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// Session & Flash
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
}));
app.use(flash());
app.use((req, res, next) => {
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');
    next();
});

app.use(checkForAuthenticationCookie('token'));

// Login route
app.get('/login', (req, res) => res.render('login'));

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
            return res.status(404).render('404');
        }

        return res.redirect(entry.redirectURL);
    } catch (err) {
        console.error(err);
        return res.status(500).send("Internal Server Error");
    }
});

// 404 catch-all
app.use((req, res) => res.status(404).render('404'));

app.listen(process.env.PORT, () => {
    console.log(`Server started at PORT ${process.env.PORT}`);
});
