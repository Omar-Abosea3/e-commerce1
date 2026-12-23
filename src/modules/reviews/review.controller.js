import { asyncHandler } from "../../core/index.js";
import { ReviewService } from "./review.service.js";

export class ReviewController {
    constructor() {
        this.reviewService = new ReviewService();
    }

    addReview = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.reviewService.addReview(req);
        return res.status(statusCode).json(data);
    });

    updateReview = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.reviewService.updateReview(req);
        return res.status(statusCode).json(data);
    });

    deleteReview = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.reviewService.deleteReview(req);
        return res.status(statusCode).json(data);
    });
}

export default ReviewController;
