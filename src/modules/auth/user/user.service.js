import { AppError } from "../../../core/index.js";
import { CloudinaryOperations } from "../../../services/cloudinary/cloudinary.service.js";
import { UserRepository } from "./user.repository.js";

export class UserService {
    constructor() {
        this.repo = new UserRepository();
        this.cloudinaryOperations = new CloudinaryOperations();
    }

    async addProfilePicture(req) {
        const user = await this.repo.findOne({ _id: req.user._id });
        const data = await this.cloudinaryOperations.upsertImage({
            data: { customId: user.customId },
            file: req.file,
            folderPath: "Users",
        });
        req.imagePath = data.folder;
        if (!user.customId) user.customId = data.customId;
        user.profile_pic = data.image;
        const savedUser = await this.repo.save(user);
        return { statusCode: 200, data: { message: "done", savedUser } };
    }

    async getAllUsers() {
        const users = await this.repo.find();
        if (users.length == 0) {
            throw new AppError("no users found", 403);
        }
        return { statusCode: 200, data: { message: "success", users } };
    }

    async deleteMyAccount(req) {
        const deletedUser = await this.repo.deleteOne({ _id: req.user._id });
        const folder = this.cloudinaryOperations.buildFolder("Users", deletedUser.customId);
        await this.cloudinaryOperations.deleteFolderAndResources(folder);
        req.imagePath = folder;
        return { statusCode: 200, data: { message: "deleted success", deletedUser } };
    }

    async deleteUser(req) {
        const { id } = req.query;
        let deletedUser;
        if (id) {
            if (req.user.role != "SuperAdmin") {
                throw new AppError("you not have permission to do this", 403);
            }
            if (await this.repo.findById(id).role == "SuperAdmin") {
                throw new AppError("you not have permission to do this", 403);
            }
            deletedUser = await this.repo.findByIdAndDelete(id);
            if (deletedUser) {
                throw new AppError("this user not founded", 404);
            }
            const folder = this.cloudinaryOperations.buildFolder("Users", deletedUser.customId);
            await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
            await this.cloudinaryOperations.deleteFolder(folder);
            req.imagePath = folder;
        }
        deletedUser = await this.repo.findByIdAndDelete(req.user._id);
        const folder = this.cloudinaryOperations.buildFolder("Users", deletedUser.customId);
        await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
        await this.cloudinaryOperations.deleteFolder(folder);
        req.imagePath = folder;
        return { statusCode: 200, data: { message: "deleted success", deletedUser } };
    }

    async updateProfile(req) {
        const { age, phone, firstName, lastName } = req.body;
        const user = await this.repo.findById(req.user._id);
        if (age) {
            if (age < 14) {
                throw new AppError("this age not permited in our site", 400);
            }
            if (user.age == age) {
                throw new AppError("your age is same with your old one", 400);
            }
            user.age = age;
        }
        if (phone) {
            if (user.phone == phone) {
                throw new AppError("this number is already used by you", 400);
            }
            if (await this.repo.findOne({ phone })) {
                throw new AppError("this number is already used by another account", 400);
            }
            user.phone = phone;
        }
        if (firstName) {
            if (user.firstName == firstName) {
                throw new AppError("your first name is same with your old one", 400);
            }
            user.firstName = firstName;
        }
        if (lastName) {
            if (user.lastName == lastName) {
                throw new AppError("your last name is same with your old one", 400);
            }
            user.lastName = lastName;
        }
        await this.repo.save(user);
        return { statusCode: 200, data: { message: "updated done", user } };
    }

    async getProfileInfo(req) {
        const profileData = await this.repo.findById(
            req.user._id,
            "-password -token -OTP -isConfirmEmail -tokens"
        );
        return { statusCode: 200, data: { message: "success", profileData } };
    }

    async searchForUsers(req) {
        const { searchKey } = req.query;
        const { role } = req.user;

        if (role == "SuperAdmin") {
            const users = await this.repo.find({
                $or: [
                    { email: { $regex: searchKey, $options: "i" } },
                    { firstName: { $regex: searchKey, $options: "i" } },
                    { lastName: { $regex: searchKey, $options: "i" } },
                    { gender: { $regex: searchKey, $options: "i" } },
                ],
            });
            if (users.length == 0) {
                throw new AppError("no users found", 404);
            }
            return { statusCode: 200, data: { message: "success", users } };
        }
        throw new AppError("you not have permission to do this", 403);
    }

    async logOutUser(req) {
        const user = await this.repo.findOne({ _id: req.user._id });
        user.status = "offline";
        user.isLoggedIn = false;
        const token = req.headers.bearertoken.slice("ecommerce__".length);
        user.tokens.splice(user.tokens.indexOf(token), 1);
        await this.repo.save(user);
        return { statusCode: 200, data: { message: "success logging out" } };
    }
}

export default UserService;
