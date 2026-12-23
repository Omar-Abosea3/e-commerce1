import { asyncHandler } from "../../core/index.js";
import { ProductService } from "./product.service.js";

export class ProductController {
    constructor() {
        this.productService = new ProductService();
    }

    addProduct = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.addProduct(req);
        return res.status(statusCode).json(data);
    });

    updateProduct = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.updateProduct(req);
        return res.status(statusCode).json(data);
    });

    deleteProduct = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.deleteProduct(req);
        return res.status(statusCode).json(data);
    });

    getAllProducts = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.getAllProducts(req);
        return res.status(statusCode).json(data);
    });

    getOneProduct = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.getOneProduct(req);
        return res.status(statusCode).json(data);
    });

    searchProduct = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.searchProduct(req);
        return res.status(statusCode).json(data);
    });

    filterProducts = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.filterProducts(req);
        return res.status(statusCode).json(data);
    });

    searchProductWithTextFromImage = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.searchProductWithTextFromImage(req);
        return res.status(statusCode).json(data);
    });

    searchProductsWithImage = asyncHandler(async (req, res) => {
        const { statusCode, data } = await this.productService.searchProductsWithImage(req);
        return res.status(statusCode).json(data);
    });
}

export default ProductController;
