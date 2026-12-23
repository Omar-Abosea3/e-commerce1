import { asyncHandler } from "../../core/index.js";
import { SubCategoryService } from "./subCategory.service.js";

export class SubCategoryController {
    constructor() {
        this.subCategoryService = new SubCategoryService();
    }

    createSubCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.createSubCategory(req);
        return res.status(statusCode).json(data);
    });

    updateSubCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.updateSubCategory(req);
        return res.status(statusCode).json(data);
    });

    deleteSubCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.deleteSubCategory(req);
        return res.status(statusCode).json(data);
    });

    getSubCategories = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.getSubCategories(req);
        return res.status(statusCode).json(data);
    });

    getOneSubCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.getOneSubCategory(req);
        return res.status(statusCode).json(data);
    });

    searchSubCategory = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.subCategoryService.searchSubCategory(req);
        return res.status(statusCode).json(data);
    });
}

export default SubCategoryController;
