import moment from "moment";
import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { CouponRepository } from "./coupon.repository.js";
import { UserRepository } from "../auth/user/user.repository.js";

export class CouponService {
    constructor() {
        this.couponRepository = new CouponRepository();
        this.userRepository = new UserRepository();
    }

    async createCoupon(req) {
        const { couponCode, couponAmount, fromDate, toDate, isPercentage, isFixedAmount } = req.body;

        const findCoupon = await this.couponRepository.findOne({ couponCode });
        if (findCoupon) {
            throw new AppError('duplicate couponeCode', 409);
        }

        if ((!isFixedAmount && !isPercentage) || (isFixedAmount && isPercentage)) {
            throw new AppError('select if the coupon is percentage or fixed amount', 400);
        }
        if (!fromDate && !toDate) {
            throw new AppError('please select a valid date range for this coupon', 400);
        }

        if (moment().isAfter(fromDate)) {
            throw new AppError('enter a valid from date and', 400);
        }
        if (moment(toDate).isSameOrBefore(fromDate)) {
            throw new AppError('the end date should be greater than start date ', 400);
        }

        const couponObject = {
            couponCode,
            couponAmount,
            fromDate,
            toDate,
            isPercentage,
            isFixedAmount,
            couponAssignedtoUsers: [{ userId: req.user._id, maxUsage: 3 }],
            createdBy: req.user._id,
        };

        const coupon = await this.couponRepository.create(couponObject);
        if (!coupon) {
            throw new AppError('coupon not created', 400);
        }
        return { statusCode: 200, data: { message: 'success', coupon } };
    }

    async updateCoupon(req) {
        const { id } = req.params;
        const { couponCode, couponAmount, fromDate, toDate } = req.body;
        const findCoupon = await this.couponRepository.findById(id);
        if (!findCoupon) {
            throw new AppError('this coupon not founded', 404);
        }
        if (couponCode) {
            if (findCoupon.couponCode == couponCode || await this.couponRepository.findOne(couponCode)) {
                throw new AppError('duplicate couponeCode enter a different one', 400);
            }
            findCoupon.couponCode = couponCode;
        }
        if (couponAmount) {
            if (findCoupon.couponAmount == couponAmount) {
                throw new AppError('enter a new coupon Amount', 400);
            }
            findCoupon.couponAmount = couponAmount;
        }
        if (fromDate && toDate) {
            if (moment(findCoupon.fromDate).isSame(fromDate) || moment(findCoupon.toDate).isSame(toDate)) {
                throw new AppError('enter a new or a valid from date and to date', 400);
            }
            if (moment(toDate).isBefore(fromDate)) {
                throw new AppError('the end date should be greater than start date ', 400);
            }
            if (moment().isSameOrAfter(toDate) || moment().isAfter(fromDate)) {
                throw new AppError('the end date and start date should be greater than this day', 400);
            }
            findCoupon.fromDate = fromDate;
            findCoupon.toDate = toDate;
        }
        if (fromDate) {
            if (moment(findCoupon.fromDate).isSame(fromDate)) {
                throw new AppError('enter a new from date', 400);
            }
            if (moment(findCoupon.toDate).isBefore(fromDate)) {
                throw new AppError('the end date should be greater than start date and start date from this day', 501);
            }
            if (moment().isSameOrAfter(findCoupon.toDate) || moment().isAfter(fromDate)) {
                throw new AppError('the end date and start date should be greater than this day', 400);
            }
            findCoupon.fromDate = fromDate;
        }
        if (toDate) {
            if (moment(findCoupon.toDate) == moment(toDate)) {
                throw new AppError('enter a new or valid to date', 400);
            }
            if (moment(findCoupon.fromDate).isAfter(toDate)) {
                throw new AppError('the end date should be greater than start date and greater than this day and start date from this day', 501);
            }
            if (moment().isSameOrAfter(toDate)) {
                throw new AppError('the end date should be greater than this day', 400);
            }
            findCoupon.toDate = toDate;
        }
        await this.couponRepository.save(findCoupon);
        return { statusCode: 200, data: { message: 'success', findCoupon } };
    }

    async deleteCoupon(req) {
        const { id } = req.params;
        const user = await this.userRepository.findById(req.user._id);
        const findCoupon = await this.couponRepository.findById(id);
        if (!findCoupon) {
            throw new AppError('this coupon is not founded', 404);
        }
        if (user.role == systemRoles.ADMIN && user._id.toString() != findCoupon.createdBy.toString()) {
            throw new AppError('this coupon do not created by this Admin', 400);
        }
        await this.couponRepository.findByIdAndDelete(id);
        return { statusCode: 200, data: { message: 'deleted done' } };
    }

    async getAllAssignedCoupons(req) {
        const coupons = await this.couponRepository.find({ "couponAssignedtoUsers.userId": req.user._id });
        if (coupons.length == 0) {
            throw new AppError("this user not have a coupon", 404);
        }
        return { statusCode: 200, data: { message: 'success', coupons } };
    }

    async getAllCoupons(req) {
        const user = await this.userRepository.findById(req.user._id);
        if (user.role == systemRoles.ADMIN) {
            const coupons = await this.couponRepository.find({ createdBy: user._id });
            if (coupons.length == 0) {
                throw new AppError("no founded coupons for this Admin", 404);
            }
            return { statusCode: 200, data: { message: 'success', coupons } };
        }
        const coupons = await this.couponRepository.find();
        if (coupons.length == 0) {
            throw new AppError("no founded coupons", 404);
        }
        return { statusCode: 200, data: { message: 'success', coupons } };
    }
}

export default CouponService;
