import { asyncHandler } from "../../core/index.js";
import { CouponService } from "./coupon.service.js";

export class CouponController {
    constructor() {
        this.couponService = new CouponService();
    }

    createCoupon = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.couponService.createCoupon(req);
        return res.status(statusCode).json(data);
    });

    updateCoupon = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.couponService.updateCoupon(req);
        return res.status(statusCode).json(data);
    });

    deleteCoupon = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.couponService.deleteCoupon(req);
        return res.status(statusCode).json(data);
    });

    getAllAssignedCoupons = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.couponService.getAllAssignedCoupons(req);
        return res.status(statusCode).json(data);
    });

    getAllCoupons = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.couponService.getAllCoupons(req);
        return res.status(statusCode).json(data);
    });
}

export default CouponController;
