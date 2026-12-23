import { Router } from "express";
import allowedEstensions from "../../constants/allowedExtensions.js";
import { ProductController } from "./product.controller.js";
import authentication from "../../middleware/authentication.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { addProductSchema, deleteProductSchema, getOneProductSchema, searchProductSchema, updateProductSchema } from "./product.validationSchema.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import MulterServices from "../../services/fileUpload/multer.service.js";

const router = Router();
const productController = new ProductController();
const multerServices = new MulterServices();

router.post('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).array('image', 3), validationCoreFunction(addProductSchema), productController.addProduct);
router.put('/', authentication(roleSecurity.private), logOutMiddleware, multerServices.multerCloudinary(allowedEstensions.Images).array('image', 3), validationCoreFunction(updateProductSchema), productController.updateProduct);
router.delete('/:id', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deleteProductSchema), productController.deleteProduct);
router.get('/', productController.getAllProducts);
router.get('/product/:id', validationCoreFunction(getOneProductSchema), productController.getOneProduct);
router.get('/search', validationCoreFunction(searchProductSchema), productController.searchProduct);
router.post('/search', multerServices.multerLocal(allowedEstensions.Images).single('image'), productController.searchProductWithTextFromImage);
router.post('/search-image', multerServices.multerLocal(allowedEstensions.Images).single('image'), productController.searchProductsWithImage);
router.get('/filter', productController.filterProducts);

export default router;
