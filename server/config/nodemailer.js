const { parse } = require("dotenv");
const nodemailer = require("nodemailer");

// Create a transporter using SMTP
const transporter = nodemailer.createTransport({
    host: "smtp.example.com",
    port: 587,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
});

const sendEmail = async ({to, subject, boby}) => {
    const response = await transporter.sendMail({
        from: process.env.SENDER_EMAIL, 
        to, 
        subject,
        html: boby, 
    });
    return response
}

export default sendEmail