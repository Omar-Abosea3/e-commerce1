export class AppError extends Error {
    constructor(message, cause) {
        super(message);
        this.name = "AppError";
        this.cause = cause;
    }
}

export default AppError;
