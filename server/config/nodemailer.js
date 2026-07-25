import nodemailer from "nodemailer";

// Lazy singleton transporter — guarantees env vars are loaded before creation
let transporter;
function getTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: "smtp-relay.brevo.com",
            port: 587,
            secure: false, // 587 = STARTTLS, not implicit TLS
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
    }
    return transporter;
}

const sendEmail = async ({ to, subject, body }) => {
    console.log("Sending email...", { to, subject });
    try {
        const t = getTransporter();
        const response = await t.sendMail({
            from: process.env.SENDER_EMAIL,
            to,
            subject,
            html: body,
        });
        console.log("SMTP response:", response.response, "messageId:", response.messageId);
        return response;
    } catch (err) {
        console.error("Failed to send email via Brevo SMTP:", err.message, err.stack);
        throw err; // let the caller (Inngest step) know it failed, so retries kick in
    }
};

export default sendEmail;