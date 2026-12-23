import { Router } from "express";
import allowedEstensions from "../../constants/allowedExtensions.js";
import { CategoryController } from "./category.controller.js";
import authentication from "../../middleware/authentication.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { createCategorySchema, deleteCategorySchema, getOneCategorySchema, searchCategorySchema, updateCategorySchema } from "./category.validationSchema.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import MulterServices from "../../services/fileUpload/multer.service.js";

const router = Router();
const categoryController = new CategoryController();
const multerServices = new MulterServices();

router.post('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(createCategorySchema), categoryController.createCategory);
router.get('/', categoryController.getAllCategories);
router.get('/category/:id', validationCoreFunction(getOneCategorySchema), categoryController.getOneCategory);
router.delete('/:categoryId', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deleteCategorySchema), categoryController.deleteCategory);
router.put('/:categoryId', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(updateCategorySchema), categoryController.updateCategory);
router.get('/search', validationCoreFunction(searchCategorySchema), categoryController.searchCategory);

export default router;
