import multer from "multer";
import { AppError } from "../../core/index.js";

export default class MulterServices {
    constructor() {
        this.multer = multer;
        this.allowedEstensions = [];
    }

    multerCloudinary(allowedEstensionsArray) {
        this.validateAllowedExtentions(allowedEstensionsArray);
        const storage = this.multer.diskStorage({});
        const fileFilter = this.createFileFilter(this.allowedEstensions);
        return this.createFileUpload(fileFilter, storage);
    }

    multerLocal(allowedEstensionsArray) {
        this.validateAllowedExtentions(allowedEstensionsArray);
        const storage = this.multer.diskStorage({
            destination: (req, file, cb) => {
                return cb(null, "./uploads");
            },
            filename: (req, file, cb) => {
                return cb(null, file.originalname);
            },
        });
        const fileFilter = this.createFileFilter(this.allowedEstensions);
        return this.createFileUpload(fileFilter, storage);
    }

    createFileFilter(allowedMimetype) {
        return (req, file, cb) => {
            if (!allowedMimetype.includes(file.mimetype)) {
                return cb(new AppError("invalid extension", 400), false);
            }
            return cb(null, true);
        };
    }

    createFileUpload(fileFilter, storage) {
        return this.multer({ fileFilter, storage });
    }

    validateAllowedExtentions(allowedExtensions) {
        if (!allowedExtensions || !allowedExtensions?.length) {
            throw new AppError("You Must Pass Allowed Extentions", 400);
        }
        this.allowedEstensions = allowedExtensions;
    }
};
