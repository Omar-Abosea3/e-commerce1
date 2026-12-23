import { asyncHandler } from "../../core/index.js";
import { CategoryService } from "./category.service.js";

export class CategoryController {
    constructor() {
        this.categoryService = new CategoryService();
    }

    createCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.createCategory(req);
        return res.status(statusCode).json(data);
    });

    updateCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.updateCategory(req);
        return res.status(statusCode).json(data);
    });

    deleteCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.deleteCategory(req);
        return res.status(statusCode).json(data);
    });

    getAllCategories = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.getAllCategories(req);
        return res.status(statusCode).json(data);
    });

    getOneCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.getOneCategory(req);
        return res.status(statusCode).json(data);
    });

    searchCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.categoryService.searchCategory(req);
        return res.status(statusCode).json(data);
    });
}

export default CategoryController;
