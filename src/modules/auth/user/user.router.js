import { Router } from "express";
import { UserController } from "./user.controller.js";
import allowedEstensions from "../../../constants/allowedExtensions.js";
import authentication from "../../../middleware/authentication.js";
import { validationCoreFunction } from "../../../middleware/validation.js";
import { deleteUserSchema, updateUserSchema } from "./user.validationSchema.js";
import logOutMiddleware from "../../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../../constants/systemRoles.js";
import MulterServices from "../../../services/fileUpload/multer.service.js";

const router = Router();
const userController = new UserController();
const multerServices = new MulterServices();

router.post('/profile_pic', authentication(roleSecurity.available), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('profile_pic'), userController.addProfilePicture);
router.get('/', authentication(roleSecurity.veryPrivate), logOutMiddleware, userController.getAllUsers);
router.delete('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(deleteUserSchema), userController.deleteUser);
router.put('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(updateUserSchema), userController.updateProfile);
router.get('/profile', authentication(roleSecurity.available), logOutMiddleware, userController.getProfileInfo);
router.get('/search', authentication(roleSecurity.private), logOutMiddleware, userController.searchForUsers);
router.get('/logout', authentication(roleSecurity.available), logOutMiddleware, userController.logOutUser);

export default router;
