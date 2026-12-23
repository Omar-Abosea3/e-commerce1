import slugify from "slugify";
import { nanoid } from "nanoid";
import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { CloudinaryOperations } from "../../services/cloudinary/cloudinary.service.js";
import { SubCategoryRepository } from "./subCategory.repository.js";
import { CategoryRepository } from "../categories/category.repository.js";
import { ProductRepository } from "../Products/product.repository.js";

export class SubCategoryService {
    constructor() {
        this.subCategoryRepository = new SubCategoryRepository();
        this.categoryRepository = new CategoryRepository();
        this.productRepository = new ProductRepository();
        this.cloudinaryOperations = new CloudinaryOperations();
    }

    async createSubCategory(req) {
        const { name, arName } = req.body;
        const { categoryId } = req.query;
        const category = await this.categoryRepository.findById(categoryId);
        if (!category) {
            throw new AppError("invalid categoryId", 400);
        }
        if (await this.subCategoryRepository.findOne({ $or: [{ name }, { arName }] })) {
            throw new AppError("this name is already exist , enter another name ", 409);
        }
        const slug = slugify(name);
        const arSlug = slugify(arName);
        if (!req.file) {
            throw new AppError("please upload a category image", 400);
        }
        const customId = nanoid();
        const folder = this.cloudinaryOperations.buildFolder(
            `Categories/${category.customId}/Subcategory`,
            customId
        );
        const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
            file: req.file,
            folder,
        });
        req.imagePath = folder;
        const subCategoryObject = {
            name,
            arName,
            slug,
            arSlug,
            customId,
            categoryId,
            image: {
                secure_url,
                public_id,
            },
            createdBy: req.user._id,
        };

        const subCategory = await this.subCategoryRepository.create(subCategoryObject);
        if (!subCategory) {
            await this.cloudinaryOperations.destroy(public_id);
            throw new AppError("try again later", 400);
        }

        return { statusCode: 201, data: { message: "addad done", subCategory } };
    }

    async updateSubCategory(req) {
        const { categoryId, subCategoryId } = req.query;
        const { name, arName } = req.body;
        const subCategory = await this.subCategoryRepository.findById(subCategoryId);
        if (!subCategory) {
            throw new AppError("this subCategory is not found", 404);
        }
        if (subCategory.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to edit this subCategory", 403);
        }
        const category = await this.categoryRepository.findById(
            categoryId || subCategory.categoryId
        );
        if (categoryId) {
            if (!category) {
                throw new AppError("this category is not found", 404);
            }
            subCategory.categoryId = categoryId;
        }
        if (name) {
            if (subCategory.name == name || await this.subCategoryRepository.findOne({ name })) {
                throw new AppError("new name is must different to the previuos name", 400);
            }
            const slug = slugify(name);
            subCategory.name = name;
            subCategory.slug = slug;
        }
        if (arName) {
            if (subCategory.arName == arName || await this.subCategoryRepository.findOne({ arName })) {
                throw new AppError("new name is must different to the previuos name", 400);
            }
            const arSlug = slugify(arName);
            subCategory.arName = arName;
            subCategory.arSlug = arSlug;
        }
        if (req.file) {
            await this.cloudinaryOperations.destroy(subCategory.image.public_id);
            const folder = this.cloudinaryOperations.buildFolder(
                `Categories/${category.customId}/Subcategory`,
                subCategory.customId
            );
            const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
                file: req.file,
                folder,
            });
            subCategory.image = { secure_url, public_id };
        }
        subCategory.updatedBy = req.user._id;
        await this.subCategoryRepository.save(subCategory);
        return { statusCode: 200, data: { message: "upbated done", subCategory } };
    }

    async deleteSubCategory(req) {
        const { subCategoryId } = req.params;
        const subCategory = await this.subCategoryRepository.findByIdAndDeleteWithRelations(subCategoryId);
        if (!subCategory) {
            throw new AppError("this subcategory Not found", 404);
        }
        if (subCategory.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to delete this subCategory", 403);
        }
        const folder = this.cloudinaryOperations.buildFolder(
            `Categories/${subCategory.categoryId.customId}/Subcategory`,
            subCategory.customId
        );
        await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
        await this.productRepository.deleteMany({ subCategoryId });
        return { statusCode: 200, data: { message: "deleted successfully", subCategory } };
    }

    async getSubCategories() {
        const subCategories = await this.subCategoryRepository.findAllWithCategory();
        if (subCategories.length == 0) {
            throw new AppError("not founded subCategories", 404);
        }
        return { statusCode: 200, data: { message: "success", subCategories } };
    }

    async getOneSubCategory(req) {
        const { id } = req.params;
        const subCategory = await this.subCategoryRepository.findByIdWithRelations(id);
        if (!subCategory) {
            throw new AppError("not founded subCategory", 404);
        }
        return { statusCode: 200, data: { message: "succeess", subCategory } };
    }

    async searchSubCategory(req) {
        const { searchKey } = req.query;
        const SubCategories = await this.subCategoryRepository.find({
            $or: [
                { name: { $regex: searchKey, $options: "i" } },
                { arName: { $regex: searchKey, $options: "i" } },
            ],
        });
        if (SubCategories.length == 0) {
            throw new AppError("SubCategories not founded", 404);
        }
        return { statusCode: 200, data: { message: "success", SubCategories } };
    }
}

export default SubCategoryService;
