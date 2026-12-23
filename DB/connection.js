import mongoose from "mongoose";
import logger from "../src/config/logger.js";

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.CONNECTION_DBURL_CLOUD);
        logger.info("DB connected");
    } catch (err) {
        logger.error({ err }, "Error connecting to DB");
    }
}

export default connectDB ;