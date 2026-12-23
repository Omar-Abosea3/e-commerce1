import { asyncHandler } from "../../core/index.js";
import { WishlistService } from "./wishlist.service.js";

export class WishlistController {
    constructor() {
        this.wishlistService = new WishlistService();
    }

    addtoWishlist = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.addtoWishlist(req);
        return res.status(statusCode).json(data);
    });

    removeProductFromWishlist = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.removeProductFromWishlist(req);
        return res.status(statusCode).json(data);
    });

    removeBrandFromWishlist = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.removeBrandFromWishlist(req);
        return res.status(statusCode).json(data);
    });

    removeAllWishlistProducts = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.removeAllWishlistProducts(req);
        return res.status(statusCode).json(data);
    });

    removeAllWishlistBrands = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.removeAllWishlistBrands(req);
        return res.status(statusCode).json(data);
    });

    getAllWishlistProducts = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.getAllWishlistProducts(req);
        return res.status(statusCode).json(data);
    });

    getAllWishlistBrands = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.wishlistService.getAllWishlistBrands(req);
        return res.status(statusCode).json(data);
    });
}

export default WishlistController;
