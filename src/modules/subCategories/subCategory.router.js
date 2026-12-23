import { Router } from "express";
import allowedEstensions from "../../constants/allowedExtensions.js";
import { SubCategoryController } from "./subCategory.controller.js";
import authentication from "../../middleware/authentication.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { createSubCategorySchema, deleteSubCategorySchema, getOneSubCategorySchema, searchSubCategorySchema, updateSubCategorySchema } from "./subCategory.validationSchema.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import MulterServices from "../../services/fileUpload/multer.service.js";

const router = Router();
const subCategoryController = new SubCategoryController();
const multerServices = new MulterServices();

router.post('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(createSubCategorySchema), subCategoryController.createSubCategory);
router.put('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(updateSubCategorySchema), subCategoryController.updateSubCategory);
router.delete('/:subCategoryId', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deleteSubCategorySchema), subCategoryController.deleteSubCategory);
router.get('/', subCategoryController.getSubCategories);
router.get('/subCategory/:id', validationCoreFunction(getOneSubCategorySchema), subCategoryController.getOneSubCategory);
router.get('/search', validationCoreFunction(searchSubCategorySchema), subCategoryController.searchSubCategory);

export default router;
