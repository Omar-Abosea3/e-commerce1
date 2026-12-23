import { Router } from "express";
import authentication from "../../middleware/authentication.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { ReviewController } from "./review.controller.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { addReviewSchema, deleteReviewSchema, updateReviewSchema } from "./review.validationSchema.js";

const router = Router();
const reviewController = new ReviewController();

router.post('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(addReviewSchema), reviewController.addReview);
router.put('/:reviewId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(updateReviewSchema), reviewController.updateReview);
router.delete('/:reviewId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(deleteReviewSchema), reviewController.deleteReview);

export default router;
