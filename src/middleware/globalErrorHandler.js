import logger from "../config/logger.js";

export const globalErrorHandler = (err , req , res , next) => {
    if(err){
        if(req.validationErrors){
            return res.status(err.cause || 500).json({message:"validation Errors" , Errors:req.validationErrors})
        }
        logger.error({ err, method: req.method, url: req.originalUrl, statusCode: err.cause || 500 }, "Request failed");
        return res.status(err.cause || 500).json({message:err.message})
    }
}

export default globalErrorHandler;
