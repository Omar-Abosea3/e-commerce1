import { asyncHandler } from "../../core/index.js";
import { OrderService } from "./order.service.js";

export class OrderController {
    constructor() {
        this.orderService = new OrderService();
    }

    createOrder = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.createOrder(req);
        return res.status(statusCode).json(data);
    });

    fromCartToOrder = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.fromCartToOrder(req);
        return res.status(statusCode).json(data);
    });

    successPayment = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.successPayment(req);
        return res.status(statusCode).json(data);
    });

    cancelPayment = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.cancelPayment(req);
        return res.status(statusCode).json(data);
    });

    deliverOrder = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.deliverOrder(req);
        return res.status(statusCode).json(data);
    });

    getAllUserProducts = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.orderService.getAllUserProducts(req);
        return res.status(statusCode).json(data);
    });
}

export default OrderController;
