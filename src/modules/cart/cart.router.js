import { Router } from "express";
import { CartController } from "./cart.controller.js";
import authentication from "../../middleware/authentication.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { addToCartSchema, dicreamentCounterSchema, increamentCounterSchema, removeFromCartSchema } from "./cart.validationSchema.js";
import { roleSecurity } from "../../constants/systemRoles.js";

const router = Router();
const cartController = new CartController();

router.post('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(addToCartSchema), cartController.addToCart);
router.delete('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(removeFromCartSchema), cartController.removeFromCart);
router.put('/increamentquantity', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(increamentCounterSchema), cartController.increamentCounter);
router.put('/dicreamentquantity', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(dicreamentCounterSchema), cartController.dicreamentCounter);
router.delete('/deletecart', authentication(roleSecurity.available), logOutMiddleware, cartController.deleteCart);
router.get('/', authentication(roleSecurity.available), logOutMiddleware, cartController.getUserCart);

export default router;
