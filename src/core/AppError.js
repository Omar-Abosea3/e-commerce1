export class AppError extends Error {
    constructor(message, cause) {
        super(message);
        this.cause = cause;
    }
}

export default AppError;
