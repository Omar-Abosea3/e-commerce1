import { asyncHandler } from "../../core/index.js";
import { AuthService } from "./auth.service.js";

export class AuthController {
    constructor() {
        this.authService = new AuthService();
    }

    signUp = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.signUp(req);
        return res.status(statusCode).json(data);
    });

    signIn = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.signIn(req);
        return res.status(statusCode).json(data);
    });

    generateOTP = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.generateOTP(req);
        return res.status(statusCode).json(data);
    });

    confirmEmail = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.verifyAccountByToken(req);
        return res.status(statusCode).json(data);
    });

    unsubscribeEmail = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.unsubscribeEmail(req);
        return res.status(statusCode).json(data);
    });

    resetPassword = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.resetPassword(req);
        return res.status(statusCode).json(data);
    });

    loginWithGmail = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.authService.loginWithGmail(req);
        return res.status(statusCode).json(data);
    });
}

export default AuthController;
