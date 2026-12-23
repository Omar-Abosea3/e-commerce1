import { Router } from "express";
import allowedEstensions from "../../constants/allowedExtensions.js";
import { BrandController } from "./brand.controller.js";
import authentication from "../../middleware/authentication.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { addBrandSchema, deleteBrandSchema, getOneBrandSchema, searchBrandSchema, updateBrandSchema } from "./brand.validationSchema.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import MulterServices from "../../services/fileUpload/multer.service.js";

const router = Router();
const brandController = new BrandController();
const multerServices = new MulterServices();

router.post('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(addBrandSchema), brandController.addBrand);
router.put('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).single('image'), validationCoreFunction(updateBrandSchema), brandController.updateBrand);
router.delete('/:brandId', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deleteBrandSchema), brandController.deleteBrand);
router.get('/', brandController.getAllBrands);
router.get('/brand/:id', validationCoreFunction(getOneBrandSchema), brandController.getOneBrand);
router.get('/search', validationCoreFunction(searchBrandSchema), brandController.searchBrand);

export default router;
