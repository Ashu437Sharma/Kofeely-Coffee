require("dotenv").config();
const express= require("express");
const app= express();
const dns = require("node:dns");

dns.setServers(["8.8.8.8", "1.1.1.1"]);
const path= require("path");
const ejsMate= require("ejs-mate");
const mapToken = process.env.MAP_TOKEN;
const session = require("express-session");
const MongoStore = require("connect-mongo").default;
const mongoose = require('mongoose');
const cookieParser= require('cookie-parser');
const flash = require('connect-flash');
const passport= require("passport");
const localStrategy = require("passport-local");
const User = require("./models/user.js");
const Review = require("./models/review");
const isLoggedIn = require("./middleware/isLoggedIn");
const methodOverride = require("method-override");
const dbUrl = process.env.ATLASDB_URL;
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride("_method"));
mongoose.connect(dbUrl)
    .then(()=> console.log("connected"));

app.use(cookieParser());
const store = MongoStore.create({
    mongoUrl: dbUrl,
    crypto:{
        secret: process.env.SECRET,
        touchAfter: 24*3600,
    }
});

app.use(session({
    store,
    secret:process.env.SECRET,
    resave: false,
    saveUninitialized: true,
    cookie:{
        expires: Date.now()+7*24*60*60*1000,
        maxAge: 7*24*60*60*1000,
        httpOnly: true
    }
}));

app.use(flash());
app.use(passport.initialize());
app.use(passport.session());


// Make logged-in user available in all EJS files
app.use((req, res, next) => {
    res.locals.currentUser = req.user;
    res.locals.success = req.flash("success");
    res.locals.error= req.flash("error");
    next();
});
passport.use(new localStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());
app.set("view engine","ejs");
app.engine("ejs",ejsMate);
app.set("views",path.join(__dirname,"views"));
app.use(express.static(path.join(__dirname,"public")));

app.get("/kofeely",(req,res)=>{
    res.render("Home/main.ejs",{
        mapToken: process.env.MAP_TOKEN
    });
    
});
app.get("/kofeely/Menu",(req,res)=>{
    res.render("Home/menu.ejs");
});
app.get("/kofeely/signup",(req,res)=>{
    res.render("Users/signup.ejs");
})
app.post("/kofeely/signup", async (req, res) => {
    try {
        let { username, email, password } = req.body;

        const newUser = new User({
            username,
            email
        });

        const registerUser = await User.register(newUser, password);

        console.log(registerUser);

        res.redirect("/kofeely/login");

    } catch (err) {
        console.error(err);
        res.redirect("/kofeely/signup");
    }
});
app.get("/kofeely/login",(req,res)=>{
    res.render("Users/login.ejs");
})
app.post("/kofeely/login", async (req, res, next) => {
    try {
        const { username } = req.body;

        // Check whether username exists
        const existingUser = await User.findOne({ username });

        if (!existingUser) {
            req.flash("error", "User not found. Please create an account.");
            return res.redirect("/kofeely/login");
        }

        // Authenticate using Passport
        passport.authenticate("local", (err, user, info) => {

            if (err) {
                return next(err);
            }

            // Incorrect password
            if (!user) {
                req.flash("error", "Incorrect password. Please try again.");
                return res.redirect("/kofeely/login");
            }

            // Login successful
            req.logIn(user, (err) => {
                if (err) {
                    return next(err);
                }

                return res.redirect("/kofeely");
            });

        })(req, res, next);

    } catch (err) {
        next(err);
    }
});
app.post("/kofeely/logout", (req, res, next) => {

    req.logout((err) => {

        if (err) {
            return next(err);
        }

        req.session.destroy((err) => {

            if (err) {
                return next(err);
            }

            res.clearCookie("connect.sid");
            res.redirect("/kofeely");

        });

    });

});
app.get("/kofeely/reviews", async (req, res) => {

    const reviews = await Review.find({})
        .populate("author", "username")
        .sort({ createdAt: -1 });

    res.render("reviews/show.ejs", { reviews });

});
app.post("/kofeely/reviews",
    isLoggedIn,
    async (req, res) => {

        try {

            const { text, rating } = req.body;

            const numericRating = Number(rating);

            if (!text || !text.trim()) {
                req.flash("error", "Review message cannot be empty.");
                return res.redirect("/kofeely/reviews");
            }

            if (!Number.isInteger(numericRating) ||
                numericRating < 1 ||
                numericRating > 5) {

                req.flash("error", "Rating must be between 1 and 5.");
                return res.redirect("/kofeely/reviews");
            }

            const newReview = new Review({
                text: text.trim(),
                rating: numericRating,
                author: req.user._id
            });

            await newReview.save();

            req.flash("success", "Your review has been submitted!");

            res.redirect("/kofeely/reviews");

        } catch (err) {

            console.error(err);
            req.flash("error", "Unable to submit your review.");
            res.redirect("/kofeely/reviews");

        }

    }
);
app.delete("/kofeely/reviews/:id", isLoggedIn, async (req, res) => {
    try {
        const { id } = req.params;

        const review = await Review.findById(id);

        if (!review) {
            req.flash("error", "Review not found.");
            return res.redirect("/kofeely/reviews");
        }

        // Check whether the logged-in user owns this review
        if (!review.author.equals(req.user._id)) {
            req.flash("error", "You can only delete your own review.");
            return res.redirect("/kofeely/reviews");
        }

        await Review.findByIdAndDelete(id);

        req.flash("success", "Your review has been deleted.");
        res.redirect("/kofeely/reviews");

    } catch (err) {
        console.error(err);
        req.flash("error", "Unable to delete review.");
        res.redirect("/kofeely/reviews");
    }
});
app.listen(8080,()=>{
    console.log("server is started");
})
