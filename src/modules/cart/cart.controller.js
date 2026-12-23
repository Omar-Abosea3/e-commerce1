import { asyncHandler } from "../../core/index.js";
import { CartService } from "./cart.service.js";

export class CartController {
    constructor() {
        this.cartService = new CartService();
    }

    addToCart = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.addToCart(req);
        return res.status(statusCode).json(data);
    });

    removeFromCart = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.removeFromCart(req);
        return res.status(statusCode).json(data);
    });

    increamentCounter = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.increamentCounter(req);
        return res.status(statusCode).json(data);
    });

    dicreamentCounter = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.dicreamentCounter(req);
        return res.status(statusCode).json(data);
    });

    deleteCart = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.deleteCart(req);
        return res.status(statusCode).json(data);
    });

    getUserCart = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.cartService.getUserCart(req);
        return res.status(statusCode).json(data);
    });
}

export default CartController;
