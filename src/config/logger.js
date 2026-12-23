import "./env.js";
import pino from "pino";

const logger = pino({
    level: process.env.LOG_LEVEL || "info",
    base: {
        service: "e-commerce-api",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
        paths: [
            "req.headers.authorization",
            "req.headers.bearertoken",
            "req.headers.cookie",
            "password",
            "repassword",
            "OTP",
            "token",
            "tokens",
            "*.password",
            "*.repassword",
            "*.OTP",
            "*.token",
            "*.tokens",
        ],
        censor: "[REDACTED]",
    },
});

export default logger;
