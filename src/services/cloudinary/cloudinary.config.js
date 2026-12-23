import "../../config/env.js";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || "dzbpyyumb",
    api_key: process.env.CLOUDINARY_API_KEY || "492434187679656",
    api_secret: process.env.CLOUDINARY_API_SECRET || "J_4H3jRuoNkqB3BwJnPx86_dHH4"
});

export default cloudinary;
