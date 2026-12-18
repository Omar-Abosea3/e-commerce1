import multer from "multer";

export default class MulterServices {
  constructor() {
    this.multer = multer;
    this.allowedEstensions = [];
  }

  multerCloudinary(allowedEstensionsArray) {
    this.validateAllowedExtentions(allowedEstensionsArray);
    const storage = this.multer.diskStorage({});
    const fileFilter = this.fileFilter(req, file, cb);
    return createFileUpload(fileFilter, storage);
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
    const fileFilter = this.fileFilter(req, file, cb);
    return createFileUpload(fileFilter, storage);
  }

  // multerDiskStorage(data = {}){
  //   return this.multer.diskStorage(data);
  // }

  fileFilter(req, file, cb) {
    if (!this.allowedEstensions.includes(file.mimetype)) {
      cb(new Error("invalid extension", { cause: 400 }), false);
    }
    return cb(null, true);
  }

  createFileUpload(filter, storage) {
    const fileUpload = this.multer({ filter, storage });
    return fileUpload;
  }

  validateAllowedExtentions(allowedExtensions) {
    if (!allowedExtensions || !allowedExtensions?.length) {
      throw new Error("You Must Pass Allowed Extentions", { cause: 400 });
    }
    this.allowedEstensions = allowedExtensions;
  }
}

