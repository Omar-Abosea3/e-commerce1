import { Router } from "express";
import { AuthController } from "./auth.controller.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { confirmOTPSchema, generateOTPSchema, resetPasswordSchema, signInSchema, signUpSchema, unSubscripeSchema } from "./auth.validationSchema.js";

const router = Router();
const authController = new AuthController();

router.post('/signup', validationCoreFunction(signUpSchema), authController.signUp);
router.post('/signin', validationCoreFunction(signInSchema), authController.signIn);
router.post('/generateotp', validationCoreFunction(generateOTPSchema), authController.generateOTP);
router.post('/confirmemail/:token', validationCoreFunction(confirmOTPSchema), authController.confirmEmail);
router.post('/unsubscribe', validationCoreFunction(unSubscripeSchema), authController.unsubscribeEmail);
router.post('/reset-password/:id', validationCoreFunction(resetPasswordSchema), authController.resetPassword);
router.post('/loginWithGmail', authController.loginWithGmail);

export default router;
