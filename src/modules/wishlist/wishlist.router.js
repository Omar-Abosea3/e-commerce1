import { Router } from "express";
import { WishlistController } from "./wishlist.controller.js";
import authentication from "../../middleware/authentication.js";
import { roleSecurity } from "../../constants/systemRoles.js";
import logOutMiddleware from "../../middleware/logOutMiddleware.js";
import { validationCoreFunction } from "../../middleware/validation.js";
import { addToWishlistSchema, removeBrandFromWishlistSchema, removeProductFromWishlistSchema } from "./wishlist.validationSchema.js";

const router = Router();
const wishlistController = new WishlistController();

router.post('/', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(addToWishlistSchema), wishlistController.addtoWishlist);
router.patch('/removeproduct/:productId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(removeProductFromWishlistSchema), wishlistController.removeProductFromWishlist);
router.patch('/removebrand/:brandId', authentication(roleSecurity.available), logOutMiddleware, validationCoreFunction(removeBrandFromWishlistSchema), wishlistController.removeBrandFromWishlist);
router.patch('/removeallbrands', authentication(roleSecurity.available), logOutMiddleware, wishlistController.removeAllWishlistBrands);
router.patch('/removeallproducts', authentication(roleSecurity.available), logOutMiddleware, wishlistController.removeAllWishlistProducts);
router.get('/products', authentication(roleSecurity.available), logOutMiddleware, wishlistController.getAllWishlistProducts);
router.get('/brands', authentication(roleSecurity.available), logOutMiddleware, wishlistController.getAllWishlistBrands);

export default router;
