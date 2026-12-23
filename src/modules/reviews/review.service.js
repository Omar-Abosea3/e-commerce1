import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { ReviewRepository } from "./review.repository.js";
import { OrderRepository } from "../order/order.repository.js";
import { ProductRepository } from "../Products/product.repository.js";
import { UserRepository } from "../auth/user/user.repository.js";

export class ReviewService {
    constructor() {
        this.reviewRepository = new ReviewRepository();
        this.orderRepository = new OrderRepository();
        this.productRepository = new ProductRepository();
        this.userRepository = new UserRepository();
    }

    async addReview(req) {
        const userId = req.user._id;
        const { productId } = req.query;
        // ============= if have previuos review of this product ===========
        if (await this.reviewRepository.findOne({ productId, userId })) {
            throw new AppError('you made review in this product', 403);
        }
        // ============= check product ================= .
        const isProductValidToBeReviewed = await this.orderRepository.findOne({
            userId,
            'products.productId': productId,
            orderStatus: "deliverd",
        });
        if (!isProductValidToBeReviewed) {
            throw new AppError('you should buy product first', 400);
        }

        const { reviewRate, reviewComment } = req.body;
        const reviewObject = {
            userId,
            productId,
            reviewComment,
            reviewRate,
        };

        const review = await this.reviewRepository.create(reviewObject);
        if (!review) {
            throw new AppError('review not created please try again', 400);
        }
        const product = await this.productRepository.findById(productId);
        const reviews = await this.reviewRepository.find({ productId });
        let sumOfRates = 0;
        for (const review of reviews) {
            sumOfRates += review.reviewRate;
        }
        product.rate = Number(sumOfRates / reviews.length).toFixed(2);
        await this.productRepository.save(product);
        return { statusCode: 201, data: { message: 'review done success', review, product } };
    }

    async updateReview(req) {
        const { reviewId } = req.params;
        const { reviewComment, reviewRate } = req.body;
        const review = await this.reviewRepository.findOne({ _id: reviewId, userId: req.user._id });
        if (!review) {
            throw new AppError('not founded review', 404);
        }
        const product = await this.productRepository.findById(review.productId);
        if (!product) {
            throw new AppError('this product has been removed from data', 404);
        }
        if (reviewComment) {
            if (review.reviewComment == reviewComment) {
                throw new AppError('enter new comment', 400);
            }
            review.reviewComment = reviewComment;
        }
        if (reviewRate) {
            if (review.reviewRate == reviewRate) {
                throw new AppError('enter new Rate', 400);
            }
            review.reviewRate = reviewRate;
        }
        await this.reviewRepository.save(review);

        const reviews = await this.reviewRepository.find({ productId: review.productId });
        let sumOfRates = 0;
        for (const review of reviews) {
            sumOfRates += review.reviewRate;
        }
        product.rate = Number(sumOfRates / reviews.length).toFixed(2);
        await this.productRepository.save(product);
        return { statusCode: 200, data: { message: 'review updated success', review } };
    }

    async deleteReview(req) {
        const { reviewId } = req.params;
        const review = await this.reviewRepository.findById(reviewId);
        if (!review) {
            throw new AppError('this review not founded', 404);
        }
        const product = await this.productRepository.findById(review.productId);
        if (!product) {
            throw new AppError("this product is deleted", 400);
        }
        const user = await this.userRepository.findById(req.user._id);
        let sumOfRates = 0;
        if (review.userId.toString() != user._id.toString() && user.role == systemRoles.SUPER_ADMIN) {
            await this.reviewRepository.findByIdAndDelete(reviewId);
            const reviews = await this.reviewRepository.find({ productId: review.productId });
            for (const review of reviews) {
                sumOfRates += review.reviewRate;
            }
            product.rate = Number(sumOfRates / reviews.length).toFixed(2);
            await this.productRepository.save(product);
            return { statusCode: 200, data: { message: "delete successfully" } };
        }
        if (review.userId.toString() != user._id.toString()) {
            throw new AppError('you not authorized to delete this', 401);
        }

        await this.reviewRepository.findByIdAndDelete(reviewId);
        const reviews = await this.reviewRepository.find({ productId: review.productId });
        for (const review of reviews) {
            sumOfRates += review.reviewRate;
        }
        product.rate = Number(sumOfRates / reviews.length).toFixed(2);
        await this.productRepository.save(product);
        return { statusCode: 200, data: { message: "delete successfully" } };
    }
}

export default ReviewService;
