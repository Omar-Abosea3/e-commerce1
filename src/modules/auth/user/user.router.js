import { Router } from "express";
import * as user from './user.controller.js';
import allowedEstensions from "../../../utils/allowedExtensions.js";
import authentication from "../../../middleware/authentication.js";
import { validationCoreFunction } from "../../../middleware/validation.js";
import { deleteUserSchema, updateUserSchema } from "./user.validationSchema.js";
import logOutMiddleware from "../../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../../utils/systemRoles.js";
import { asyncHandeller } from "../../../utils/errorHandlig.js";
import MulterServices from "../../../services/fileUpload/multer.service.js";
const router = Router();
const userController = new user.UserController();
const multerServices= new MulterServices();
router.post('/profile_pic' , authentication(roleSecurity.available) , logOutMiddleware  , multerServices.multerCloudinary(allowedEstensions.Images).single('profile_pic') , asyncHandeller(userController.addProfilePicture));
router.get('/' , authentication(roleSecurity.veryPrivate) , logOutMiddleware , userController.getAllUsers);
router.delete('/' , authentication(roleSecurity.available) , logOutMiddleware , validationCoreFunction(deleteUserSchema) , user.deleteUser);
router.put('/' , authentication(roleSecurity.available) , logOutMiddleware , validationCoreFunction(updateUserSchema) , user.updateProfile);
router.get('/profile' , authentication(roleSecurity.available) , logOutMiddleware , user.getProfileInfo);
router.get('/search' , authentication(roleSecurity.private) , logOutMiddleware , user.searchForUsers);
router.get('/logout' , authentication(roleSecurity.available) , logOutMiddleware , user.logOutUser);


export default router;