import { nanoid } from "nanoid";
import cloudinary from "./cloudinary.config.js";
import { AppError } from "../../core/index.js";

export class CloudinaryOperations {
    constructor() {
        this.config = cloudinary;
    }

    buildFolder(folderPath, customId) {
        return `${process.env.PROJECT_FOLDER}/${folderPath}/${customId}`;
    }

    assertFileUploaded(file, message = "you must upload a photo") {
        if (!file) {
            throw new AppError(message, 400);
        }
    }

    async uploadToFolder({ file, folder }) {
        const { secure_url, public_id } = await this.config.uploader.upload(
            file.path,
            { folder }
        );
        return { secure_url, public_id };
    }

    async uploadImage({ file, folder, deletePublicId = null, deletePrefix = false, fileRequiredMessage = "you must upload a photo" }) {
        this.assertFileUploaded(file, fileRequiredMessage);
        if (deletePublicId) {
            await this.destroy(deletePublicId);
        }
        if (deletePrefix) {
            await this.deleteResourcesByPrefix(folder);
        }
        return this.uploadToFolder({ file, folder });
    }

    async uploadMultipleImages({ files, folder, deletePublicIds = [] }) {
        const images = [];
        const publicIds = [];
        for (const file of files) {
            const uploaded = await this.uploadToFolder({ file, folder });
            images.push(uploaded);
            publicIds.push(uploaded.public_id);
        }
        if (deletePublicIds.length) {
            await this.deleteResources(deletePublicIds);
        }
        return { images, publicIds };
    }

    async upsertImage({ data = {}, file, folderPath, fileRequiredMessage = "you must upload a photo" }) {
        this.assertFileUploaded(file, fileRequiredMessage);
        const customId = data.customId || nanoid();
        const folder = this.buildFolder(folderPath, customId);
        if (data.customId) {
            await this.deleteResourcesByPrefix(folder);
        }
        const image = await this.uploadToFolder({ file, folder });
        return { image, public_id: image.public_id, customId, folder };
    }

    async destroy(publicId) {
        return this.config.uploader.destroy(publicId);
    }

    async deleteResources(publicIds) {
        return this.config.api.delete_resources(publicIds);
    }

    async deleteByPublicIds(publicIds) {
        return this.deleteResources(publicIds);
    }

    async deleteImage(data = {}, folderPath) {
        const folder = this.buildFolder(folderPath, data.customId);
        await this.deleteFolderAndResources(folder);
        return folder;
    }

    async deleteResourcesByPrefix(prefix) {
        return this.config.api.delete_resources_by_prefix(prefix);
    }

    async deleteFolder(prefix) {
        return this.config.api.delete_folder(prefix);
    }

    async deleteFolderAndResources(prefix) {
        await this.deleteResourcesByPrefix(prefix);
        await this.deleteFolder(prefix);
    }
}

export default CloudinaryOperations;
