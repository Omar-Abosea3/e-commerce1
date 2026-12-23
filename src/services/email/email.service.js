import nodemailer from "nodemailer";

export class EmailService {
    constructor() {}

    createTransporter() {
        return nodemailer.createTransport({
            service: "gmail",
            port: 465,
            secure: true,
            auth: {
                user: process.env.EMAIL,
                pass: process.env.APPPASSWORD,
            },
        });
    }

    async sendEmail({ from = process.env.EMAIL, to, subject, html, text, attachments = [] } = {}) {
        const transporter = this.createTransporter();
        const info = await transporter.sendMail({
            from,
            to,
            subject,
            html,
            text,
            attachments,
        });
        return info;
    }
}

export default EmailService;
