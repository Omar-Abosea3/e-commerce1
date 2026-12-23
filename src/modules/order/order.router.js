import { Router } from "express";
import authentication from "../../middleware/authentication.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { OrderController } from "./order.controller.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { cancelPaymentSchema, deliverOrderSchema, orderCartSchema, orderProductSchema, successPaymentSchema } from "./order.validationSchema.js";

const router = Router();
const orderController = new OrderController();

router.post('/:productId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(orderProductSchema), orderController.createOrder);
router.post('/orderallcartproducts/:cartId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(orderCartSchema), orderController.fromCartToOrder);
router.patch('/successorder', validationCoreFunction(successPaymentSchema), orderController.successPayment);
router.patch('/cancelorder', validationCoreFunction(cancelPaymentSchema), orderController.cancelPayment);
router.patch('/deliverorder', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deliverOrderSchema), orderController.deliverOrder);
router.get('/', authentication(roleSecurity.available), logOutMiddleware, orderController.getAllUserProducts);

export default router;
