import slugify from "slugify";
import { nanoid } from "nanoid";
import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { CloudinaryOperations } from "../../services/cloudinary/cloudinary.service.js";
import { CategoryRepository } from "./category.repository.js";
import { SubCategoryRepository } from "../subCategories/subCategory.repository.js";
import { ProductRepository } from "../Products/product.repository.js";

export class CategoryService {
    constructor() {
        this.categoryRepository = new CategoryRepository();
        this.subCategoryRepository = new SubCategoryRepository();
        this.productRepository = new ProductRepository();
        this.cloudinaryOperations = new CloudinaryOperations();
    }

    async createCategory(req) {
        const { name, arName } = req.body;
        const slug = slugify(name);
        const arSlug = slugify(arName);

        if (await this.categoryRepository.findOne({ $or: [{ name }, { arName }] })) {
            throw new AppError("this name is already exist please enter differnt name", 400);
        }

        if (!req.file) {
            throw new AppError("please upload the category image", 400);
        }
        const customId = nanoid();
        const folder = this.cloudinaryOperations.buildFolder("Categories", customId);
        const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
            file: req.file,
            folder,
        });
        req.imagePath = folder;

        const categoryObject = {
            name,
            arName,
            slug,
            arSlug,
            image: {
                secure_url,
                public_id,
            },
            customId,
        };

        const category = await this.categoryRepository.create(categoryObject);
        if (!category) {
            await this.cloudinaryOperations.destroy(public_id);
            throw new AppError("try again later , fail to add your category", 400);
        }
        return { statusCode: 201, data: { message: "added done", category } };
    }

    async updateCategory(req) {
        const { categoryId } = req.params;
        const { name, arName } = req.body;
        const category = await this.categoryRepository.findById(categoryId);
        if (!category) {
            throw new AppError("invalid category id or this category not found", 404);
        }
        if (category.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to edit this category", 403);
        }
        if (name) {
            if (category.name == name) {
                throw new AppError("please enter different name for this category", 400);
            }
            if (await this.categoryRepository.findOne({ name })) {
                throw new AppError("please enter a different category name , it is dublicated name", 409);
            }
            category.name = name;
            category.slug = slugify(name);
        }
        if (arName) {
            if (category.arName == arName) {
                throw new AppError("please enter different name for this category", 400);
            }
            if (await this.categoryRepository.findOne({ arName })) {
                throw new AppError("please enter a different category name , it is dublicated name", 409);
            }
            category.arName = arName;
            category.arSlug = slugify(arName);
        }

        if (req.file) {
            await this.cloudinaryOperations.destroy(category.image.public_id);
            const folder = this.cloudinaryOperations.buildFolder("Categories", category.customId);
            const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
                file: req.file,
                folder,
            });
            category.image = { secure_url, public_id };
        }
        category.updatedBy = req.user._id;
        await this.categoryRepository.save(category);
        return { statusCode: 200, data: { message: "updated done", category } };
    }

    async deleteCategory(req) {
        const { categoryId } = req.params;
        const category = await this.categoryRepository.findByIdAndDeleteWithSubCategories(categoryId);

        if (!category) {
            throw new AppError("this Category Not Found", 404);
        }
        if (category.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to delete this category", 403);
        }

        const folder = this.cloudinaryOperations.buildFolder("Categories", category.customId);
        await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
        await this.cloudinaryOperations.deleteFolder(folder);

        await this.subCategoryRepository.deleteMany({ categoryId });

        await this.productRepository.deleteMany({ categoryId });

        return { statusCode: 200, data: { message: "deleted success", category } };
    }

    async getAllCategories() {
        const categories = await this.categoryRepository.find();

        if (categories.length == 0) {
            throw new AppError("not founded categories", 404);
        }

        return { statusCode: 200, data: { message: "success", categories } };
    }

    async getOneCategory(req) {
        const { id } = req.params;
        const category = await this.categoryRepository.findByIdWithRelations(id);

        if (!category) {
            throw new AppError("not founded category", 404);
        }

        return { statusCode: 200, data: { message: "success", category } };
    }

    async searchCategory(req) {
        const { searchKey } = req.query;
        const categories = await this.categoryRepository.find({
            $or: [
                { name: { $regex: searchKey, $options: "i" } },
                { arName: { $regex: searchKey, $options: "i" } },
            ],
        });
        if (categories.length == 0) {
            throw new AppError("categories not founded", 404);
        }
        return { statusCode: 200, data: { message: "success", categories } };
    }
}

export default CategoryService;
