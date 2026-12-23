import slugify from "slugify";
import { nanoid } from "nanoid";
import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { ApiFeatures, paginationFunction } from "../../services/api/apiFeature.service.js";
import { CloudinaryOperations } from "../../services/cloudinary/cloudinary.service.js";
import { ImageProcessingService } from "../../services/image/imageProcessing.service.js";
import { ImageRecognitionService } from "../../services/image/imageRecognition.service.js";
import { ProductRepository } from "./product.repository.js";
import { CategoryRepository } from "../categories/category.repository.js";
import { SubCategoryRepository } from "../subCategories/subCategory.repository.js";
import { BrandRepository } from "../Brands/brand.repository.js";
import { CouponRepository } from "../coupon/coupon.repository.js";
import { ReviewRepository } from "../reviews/review.repository.js";

export class ProductService {
    constructor() {
        this.productRepository = new ProductRepository();
        this.categoryRepository = new CategoryRepository();
        this.subCategoryRepository = new SubCategoryRepository();
        this.brandRepository = new BrandRepository();
        this.couponRepository = new CouponRepository();
        this.reviewRepository = new ReviewRepository();
        this.cloudinaryOperations = new CloudinaryOperations();
        this.imageProcessingService = new ImageProcessingService();
        this.imageRecognitionService = new ImageRecognitionService();
    }

    async addProduct(req) {
        const { title, arTitle, desc, arDesc, appliedDiscount, price, colors, sizes, stok } = req.body;
        const { categoryId, subCategoryId, brandId } = req.query;
        const category = await this.categoryRepository.findById(categoryId);
        if (!category) {
            throw new AppError("not founded category", 404);
        }
        const subCategory = await this.subCategoryRepository.findById(subCategoryId);
        if (!subCategory) {
            throw new AppError("not founded subcategory", 404);
        }
        if (brandId) {
            const brand = await this.brandRepository.findById(brandId);
            if (!brand) {
                throw new AppError("not founded brand", 404);
            }
        }

        if (subCategory.categoryId != categoryId) {
            throw new AppError("not founded relation between this categories", 400);
        }

        const slug = slugify(title);
        const arSlug = slugify(arTitle);

        const priceAfterDiscount = Math.round(price - ((appliedDiscount || 0) / 100) * price);

        if (!req.files?.length) {
            throw new AppError("please upload pictures", 400);
        }
        const customId = nanoid();
        const folder = this.cloudinaryOperations.buildFolder(
            `Categories/${category.customId}/Subcategory/${subCategory.customId}/Products`,
            customId
        );
        const { images, publicIds } = await this.cloudinaryOperations.uploadMultipleImages({
            files: req.files,
            folder,
        });
        req.imagePath = folder;

        const productObject = {
            title,
            desc,
            arDesc,
            arTitle,
            price,
            appliedDiscount,
            priceAfterDiscount,
            colors,
            sizes,
            slug,
            arSlug,
            stok,
            categoryId,
            subCategoryId,
            images,
            customId,
            createdBy: req.user._id,
        };

        if (brandId) {
            productObject.brandId = brandId;
        }

        const product = await this.productRepository.create(productObject);
        if (!product) {
            await this.cloudinaryOperations.deleteResources(publicIds);
            throw new AppError("product not added , try again later", 400);
        }
        return { statusCode: 201, data: { message: "product added successfully", product } };
    }

    async updateProduct(req) {
        const { title, arTitle, desc, arDesc, appliedDiscount, price, colors, sizes, stok } = req.body;
        const { categoryId, subCategoryId, brandId, productId } = req.query;

        const product = await this.productRepository.findById(productId);
        if (!product) {
            throw new AppError("not founded product", 404);
        }
        if (product.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to edit this product", 403);
        }
        const category = await this.categoryRepository.findById(
            categoryId || product.categoryId
        );
        if (categoryId) {
            if (!category) {
                throw new AppError("not founded category", 404);
            }
            product.categoryId = categoryId;
        }
        const subCategory = await this.subCategoryRepository.findById(
            subCategoryId || product.subCategoryId
        );
        if (subCategoryId) {
            if (!subCategory) {
                throw new AppError("not founded subcategory", 404);
            }
            product.subCategoryId = subCategoryId;
        }
        const brand = await this.brandRepository.findById(brandId || product.brandId);
        if (brandId) {
            if (!brand) {
                throw new AppError("not founded brand", 404);
            }
            product.brandId = brandId;
        }

        if (title) {
            product.title = title;
            const slug = slugify(title);
            product.slug = slug;
        }
        if (arTitle) {
            product.arTitle = arTitle;
            const arSlug = slugify(arTitle);
            product.arSlug = arSlug;
        }
        if (desc) product.desc = desc;
        if (arDesc) product.arDesc = arDesc;
        if (colors) product.colors = colors;
        if (sizes) product.sizes = sizes;
        if (stok) product.stok = stok;

        if (appliedDiscount && price) {
            const priceAfterDiscount = Math.round(price - ((appliedDiscount || 0) / 100) * price);
            product.priceAfterDiscount = priceAfterDiscount;
            product.price = price;
            product.appliedDiscount = appliedDiscount;
        } else if (price) {
            const priceAfterDiscount =
                Math.round(price - ((product.appliedDiscount || 0) / 100) * price);
            product.priceAfterDiscount = priceAfterDiscount;
            product.price = price;
        } else if (appliedDiscount) {
            const priceAfterDiscount =
                Math.round(product.price - ((appliedDiscount || 0) / 100) * product.price);
            product.priceAfterDiscount = priceAfterDiscount;
            product.appliedDiscount = appliedDiscount;
        }
        if (req.files?.length) {
            const folder = this.cloudinaryOperations.buildFolder(
                `Categories/${category.customId}/Subcategory/${subCategory.customId}/Products`,
                product.customId
            );
            const images = [];
            for (const file of req.files) {
                const uploaded = await this.cloudinaryOperations.uploadToFolder({ file, folder });
                images.push(uploaded);
            }
            const publicIds = [];
            for (const image of product.images) {
                publicIds.push(image.public_id);
            }
            await this.cloudinaryOperations.deleteResources(publicIds);
            product.images = images;
        }
        product.updatedBy = req.user._id;
        await this.productRepository.save(product);
        return { statusCode: 200, data: { message: "updated success", product } };
    }

    async deleteProduct(req) {
        const { id } = req.params;
        const product = await this.productRepository.findByIdAndDeleteWithRelations(id);
        if (!product) {
            throw new AppError("this product is not founded", 404);
        }
        if (product.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to delete this product", 403);
        }
        const publicIds = [];
        for (const image of product.images) {
            publicIds.push(image.public_id);
        }
        await this.cloudinaryOperations.deleteResources(publicIds);
        const folder = this.cloudinaryOperations.buildFolder(
            `Categories/${product.categoryId.customId}/Subcategory/${product.subCategoryId.customId}/Products`,
            product.customId
        );
        await this.cloudinaryOperations.deleteFolder(folder);
        await this.reviewRepository.deleteMany({ productId: id });
        return { statusCode: 200, data: { message: "deleted done", product } };
    }

    async getAllProducts(req) {
        const { page, size } = req.query;
        const { limit, skip } = paginationFunction({ page, size });
        let products;
        if (page || size) {
            products = await this.productRepository.findAllPaginated({ limit, skip });
        } else {
            products = await this.productRepository.findAll();
        }
        if (products.length == 0) {
            throw new AppError("no products founded", 404);
        }
        return { statusCode: 200, data: { message: "success", products } };
    }

    async getOneProduct(req) {
        const { id } = req.params;
        const product = await this.productRepository.findByIdWithDetails(id);
        if (!product) {
            throw new AppError("this product is not found", 404);
        }
        let coupons;
        if (req.user) {
            coupons = await this.couponRepository.find({ "couponAssignedtoUsers.userId": req.user._id });
        }

        return { statusCode: 209, data: { message: "success", product, coupons } };
    }

    async searchProduct(req) {
        const { searchKey } = req.query;
        const products = await this.productRepository.searchProducts(searchKey);
        if (products.length == 0) {
            throw new AppError("products not founded", 404);
        }
        return { statusCode: 200, data: { message: "success", products } };
    }

    async filterProducts(req) {
        let products;
        let productsLength;
        const hasKeys = !!Object.keys(req.query).length;
        if (hasKeys) {
            const ApiFeaturesInstance = new ApiFeatures(
                this.productRepository.findForFilter(),
                req.query
            )
                .sort()
                .filters()
                .search()
                .pagination();
            products = await ApiFeaturesInstance.mongooseQuery;

            // getProductsLength
            const ApiFeaturesInstanceLength = new ApiFeatures(
                this.productRepository.findForFilter(),
                req.query
            )
                .sort()
                .filters()
                .search();
            productsLength = await ApiFeaturesInstanceLength.mongooseQuery;
        } else {
            products = await this.productRepository.findForFilter({ includeAppliedDiscount: true });
        }

        if (products.length == 0) {
            throw new AppError("no products founded", 400);
        }
        return {
            statusCode: 200,
            data: {
                message: "success",
                products,
                numOfPages: Math.ceil(productsLength.length / parseInt(req.query.size)),
            },
        };
    }

    async searchProductWithTextFromImage(req) {
        const { imageLang } = req.query;
        const inputPath = `./uploads/${req.file.originalname}`;
        const outputPath = `./uploads/preprocessed_${req.file.originalname}`;

        // Preprocess the image
        await this.imageProcessingService.preprocessImage(inputPath, outputPath, "text");
        const image2 = this.imageProcessingService.readFile(outputPath);
        const text = await this.imageProcessingService.recognizeText(image2, imageLang);
        const products = await this.productRepository.searchByText(
            this.imageProcessingService.cutStringAtNewline(text)
        );

        if (products.length === 0) {
            throw new AppError(
                `no products founded of ${this.imageProcessingService.cutStringAtNewline(text)}`,
                404
            );
        }

        return { statusCode: 200, data: { message: 'success', products, text: text } };
    }

    async searchProductsWithImage(req) {
        const inputPath = `./uploads/${req.file.originalname}`;
        const outputPath = `./uploads/preprocessed_${req.file.originalname}`;

        // Preprocess the image
        await this.imageProcessingService.preprocessImage(inputPath, outputPath, "image");
        const image = this.imageProcessingService.readFile(outputPath);
        if (!image) {
            throw new AppError('Please upload a photo', 400);
        }
        const data = await this.imageRecognitionService.predict(image, req.file);
        if (data.error) {
            throw new AppError(data.error, 400);
        }
        const subCategory = await this.subCategoryRepository.findByNameWithProducts(data.name);
        let products;
        if (!subCategory || subCategory.Products?.length === 0) {
            products = await this.productRepository.searchByText(data.name);
        } else {
            products = subCategory.Products;
        }

        if (!products.length) {
            throw new AppError(`no products founded for ${data.name}`, 404);
        }

        return {
            statusCode: 200,
            data: {
                message: 'success',
                products,
                text: data.name,
                numOfPages: Math.ceil(products.length / parseInt(30)),
            },
        };
    }
}

export default ProductService;
