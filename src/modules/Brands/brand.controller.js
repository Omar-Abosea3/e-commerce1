import { asyncHandler } from "../../core/index.js";
import { BrandService } from "./brand.service.js";

export class BrandController {
    constructor() {
        this.brandService = new BrandService();
    }

    addBrand = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.addBrand(req);
        return res.status(statusCode).json(data);
    });

    updateBrand = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.updateBrand(req);
        return res.status(statusCode).json(data);
    });

    deleteBrand = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.deleteBrand(req);
        return res.status(statusCode).json(data);
    });

    getAllBrands = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.getAllBrands(req);
        return res.status(statusCode).json(data);
    });

    getOneBrand = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.getOneBrand(req);
        return res.status(statusCode).json(data);
    });

    searchBrand = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.brandService.searchBrand(req);
        return res.status(statusCode).json(data);
    });
}

export default BrandController;
