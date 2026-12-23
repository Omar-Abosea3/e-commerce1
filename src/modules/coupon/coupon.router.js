import { Router } from "express";
import { CouponController } from "./coupon.controller.js";
import { createCouponSchema, deleteCouponSchema, updateCouponSchema } from "./coupon.validationSchema.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import authentication from "../../middleware/authentication.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { roleSecurity } from "../../constants/systemRoles.js";

const router = Router();
const couponController = new CouponController();

router.post('/', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(createCouponSchema), couponController.createCoupon);
router.put('/:id', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(updateCouponSchema), couponController.updateCoupon);
router.delete('/:id', authentication(roleSecurity.private), logOutMiddleware, validationCoreFunction(deleteCouponSchema), couponController.deleteCoupon);
router.get('/', authentication(roleSecurity.available), logOutMiddleware, couponController.getAllAssignedCoupons);
router.get('/allcoupons', authentication(roleSecurity.private), logOutMiddleware, couponController.getAllCoupons);

export default router;
