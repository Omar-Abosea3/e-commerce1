import { nanoid } from "nanoid";
import cloudinary from "../../utils/cloudinaryConfigration.js";

export class CloudinaryOperations {
  constructor() {
    this.config = cloudinary;
  }

  checkFileUploaded(file) {
    if (!file) {
      return next(new Error("you must upload a photo", { cause: 400 }));
    }
  }

  async uplaodImages(data, req, folderPath) {
    this.checkFileUploaded(req.file);
    if (!data.customId) {
      return this.imageCustomIdNotExist(req, folderPath);
    }
    return imageCustomIdExist(data, req, folderPath);
  }

  async imageCustomIdExist(data, req, folderPath) {
    await this.config.api.delete_resources_by_prefix(
      `${process.env.PROJECT_FOLDER}/${folderPath}/${data.customId}`,
    );
    const { secure_url, public_id } = await this.config.uploader.upload(
      req.file.path,
      {
        folder: `${process.env.PROJECT_FOLDER}/${folderPath}/${data.customId}`,
      },
    );
    req.imagePath = `${process.env.PROJECT_FOLDER}/${folderPath}/${data.customId}`;
    return { profile_pic: { secure_url, public_id } };
  }

  async imageCustomIdNotExist(req, folderPath) {
    const customId = nanoid();
    const { public_id, secure_url } = await this.config.uploader.upload(
      req.file.path,
      {
        folder: `${process.env.PROJECT_FOLDER}/${folderPath}/${customId}`,
      },
    );
    req.imagePath = `${process.env.PROJECT_FOLDER}/${folderPath}/${customId}`;
    return { profile_pic: { public_id, secure_url }, customId };
  }

  async deleteImage(req , folderPath , deletedItem) {
    await this.config.api.delete_resources_by_prefix(
      `${process.env.PROJECT_FOLDER}/${folderPath}/${deletedItem.customId}`,
    );
    await this.config.api.delete_folder(
      `${process.env.PROJECT_FOLDER}/${folderPath}/${deletedItem.customId}`,
    );
    req.imagePath = `${process.env.PROJECT_FOLDER}/${folderPath}/${deletedItem.customId}`;
  }
};
