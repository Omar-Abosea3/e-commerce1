import multer from "multer";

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
      destination: (req, file, cd) => {
        return cd(null, "./uploads");
      },
      filename: (req, file, cb) => {
        return cb(null, file.originalname);
      },
    });
    return this.createFileUpload(this.fileFilter, storage);
  }


  createFileFilter(allowedMimetype) {
    return (req, file, cb) => {
      if (!allowedMimetype.includes(file.mimetype)) {
        cb(new Error("invalid extension", { cause: 400 }), false);
      }
      return cb(null, true);
    };
  }

  createFileUpload(filter, storage) {
    return this.multer({ filter, storage });
  }

  validateAllowedExtentions(allowedExtensions) {
    if (!allowedExtensions || !allowedExtensions?.length) {
      throw new Error("You Must Pass Allowed Extentions", { cause: 400 });
    }
    this.allowedEstensions = allowedExtensions;
  }
  
};
