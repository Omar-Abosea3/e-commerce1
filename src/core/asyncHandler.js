import logger from "../config/logger.js";
import { AppError } from "./AppError.js";
import CloudinaryOperations from "../services/cloudinary/cloudinary.service.js";

// Behavior-compatible with the old asyncHandeller:
// expected AppErrors are forwarded untouched; anything unexpected still cleans
// req.imagePath in Cloudinary and becomes 500 "request Error".
const cloudinary = new CloudinaryOperations();
export const asyncHandler = (fn) => {
    return (req, res, next) => {
        return fn(req, res, next)
            .catch(async (err) => {
                if (err instanceof AppError) {
                    return next(err);
                }
                logger.error({ err }, "Unhandled error in async handler");
                if (req.imagePath) {
                    await cloudinary.deleteResourcesByPrefix(req.imagePath);
                    await cloudinary.deleteFolder(req.imagePath);
                }
                return next(new Error('request Error', { cause: 500 }));
            });
    };
};

export default asyncHandler;
