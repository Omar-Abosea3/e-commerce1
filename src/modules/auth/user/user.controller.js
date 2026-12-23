import { asyncHandler } from "../../../core/index.js";
import { UserService } from "./user.service.js";

export class UserController {
    constructor() {
        this.userService = new UserService();
    }

    addProfilePicture = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.addProfilePicture(req);
        return res.status(statusCode).json(data);
    });

    getAllUsers = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.getAllUsers(req);
        return res.status(statusCode).json(data);
    });

    deleteMyAccount = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.deleteMyAccount(req);
        return res.status(statusCode).json(data);
    });

    deleteUser = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.deleteUser(req);
        return res.status(statusCode).json(data);
    });

    updateProfile = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.updateProfile(req);
        return res.status(statusCode).json(data);
    });

    getProfileInfo = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.getProfileInfo(req);
        return res.status(statusCode).json(data);
    });

    searchForUsers = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.searchForUsers(req);
        return res.status(statusCode).json(data);
    });

    logOutUser = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.userService.logOutUser(req);
        return res.status(statusCode).json(data);
    });
}

export default UserController;
