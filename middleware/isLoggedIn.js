module.exports = (req, res, next) => {

    if (!req.isAuthenticated()) {
        req.flash("error", "You must be logged in to write a review.");
        return res.redirect("/kofeely/login");
    }

    next();
};