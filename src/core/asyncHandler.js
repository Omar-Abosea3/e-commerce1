import cloudinary from "../utils/cloudinaryConfigration.js";
import { AppError } from "./AppError.js";

// Behavior-compatible with src/utils/errorHandlig.js asyncHandeller:
// expected AppErrors are forwarded untouched; anything unexpected still cleans
// req.imagePath in Cloudinary and becomes 500 "request Error".
export const asyncHandler = (fn) => {
    return (req, res, next) => {
        return fn(req, res, next)
            .catch(async (err) => {
                if (err instanceof AppError) {
                    return next(err);
                }
                console.log(err);
                if (req.imagePath) {
                    await cloudinary.api.delete_resources_by_prefix(req.imagePath);
                    await cloudinary.api.delete_folder(req.imagePath);
                }
                return next(new Error('request Error', { cause: 500 }));
            });
    };
};

export default asyncHandler;
