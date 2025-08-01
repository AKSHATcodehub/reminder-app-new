const express = require('express');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const Reminder = require('../models/reminder');
const User = require('../models/user');
const router = express.Router();

// Middleware for authentication
const protect = async (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
        return res.status(401).json({ message: 'Not authorized' });
    }
    try {
        const decoded = jwt.verify(token, process.env.TOKEN_SECRET_KEY);
        req.user = decoded.id;
        next();
    } catch (error) {
        res.status(401).json({ message: 'Not authorized' });
    }
};

// Create Reminder
router.post('/create', protect, async (req, res) => {
    const { title, description, date } = req.body;

    const reminder = new Reminder({
        user: req.user,
        title,
        description,
        date,
    });

    await reminder.save();
    res.status(201).json(reminder);
});

// Get Upcoming Reminders
router.get('/upcoming', protect, async (req, res) => {
    const reminders = await Reminder.find({
        user: req.user,
        date: { $gte: new Date() }
    }).sort('date');
    res.json(reminders);
});

// Send Email Reminder
const sendEmailReminder = async (email, reminder) => {
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const mailOptions = {
        from: process.env.EMAIL_USER,
        to: email,
        subject: `Reminder: ${reminder.title}`,
        text: `${reminder.description}\nScheduled for: ${reminder.date}`,
    };

    await transporter.sendMail(mailOptions);
};

// Cron Job to check for reminders and send emails (example: every minute)
setInterval(async () => {
    const reminders = await Reminder.find({ date: { $lte: new Date() }, isCompleted: false });
    for (const reminder of reminders) {
        const user = await User.findById(reminder.user);
        if (user) {
            await sendEmailReminder(user.email, reminder);
            reminder.isCompleted = true;
            await reminder.save();
        }
    }
}, 60000); // Runs every minute

module.exports = router;
