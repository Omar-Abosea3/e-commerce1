import slugify from "slugify";
import { nanoid } from "nanoid";
import { AppError } from "../../core/index.js";
import systemRoles from "../../constants/systemRoles.js";
import { CloudinaryOperations } from "../../services/cloudinary/cloudinary.service.js";
import { BrandRepository } from "./brand.repository.js";
import { ProductRepository } from "../Products/product.repository.js";

export class BrandService {
    constructor() {
        this.brandRepository = new BrandRepository();
        this.productRepository = new ProductRepository();
        this.cloudinaryOperations = new CloudinaryOperations();
    }

    async addBrand(req) {
        const { name, arName } = req.body;
        if (await this.brandRepository.findOne({ $or: [{ name }, { arName }] })) {
            throw new AppError('this brand has been added before, add new brands', 400);
        }
        const slug = slugify(name);
        const arSlug = slugify(arName);

        if (!req.file) {
            throw new AppError("please upload the logo of the brand", 400);
        }
        const customId = nanoid();
        const folder = this.cloudinaryOperations.buildFolder("Brands", customId);
        const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
            file: req.file,
            folder,
        });
        req.imagePath = folder;

        const brandObject = {
            name,
            arName,
            slug,
            arSlug,
            logo: {
                secure_url,
                public_id,
            },
            customId,
            createdBy: req.user._id,
        };

        const brand = await this.brandRepository.create(brandObject);
        if (!brand) {
            await this.cloudinaryOperations.destroy(public_id);
            throw new AppError("brand not added , try again later", 400);
        }
        return { statusCode: 201, data: { message: "added done", brand } };
    }

    async updateBrand(req) {
        const { brandId } = req.query;
        const { name, arName } = req.body;
        const brand = await this.brandRepository.findById(brandId);
        if (!brand) {
            throw new AppError("not founded brand", 404);
        }
        if (brand.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to edit this brand", 403);
        }
        if (name) {
            if (name == brand.name || (await this.brandRepository.findOne({ name }))) {
                throw new AppError("this brand is already founded , please enter new name", 409);
            }
            const slug = slugify(name);
            brand.name = name;
            brand.slug = slug;
        }
        if (arName) {
            if (arName == brand.arName || (await this.brandRepository.findOne({ arName }))) {
                throw new AppError("this brand is already founded , please enter new name", 409);
            }
            const arSlug = slugify(arName);
            brand.arName = name;
            brand.arSlug = arSlug;
        }
        if (req.file) {
            await this.cloudinaryOperations.destroy(brand.logo.public_id);
            const folder = this.cloudinaryOperations.buildFolder("Brands", brand.customId);
            const { secure_url, public_id } = await this.cloudinaryOperations.uploadToFolder({
                file: req.file,
                folder,
            });
            brand.logo = { secure_url, public_id };
        }
        brand.updatedBy = req.user._id;
        await this.brandRepository.save(brand);
        return { statusCode: 200, data: { message: "updated done", brand } };
    }

    async deleteBrand(req) {
        const { brandId } = req.params;
        const brand = await this.brandRepository.findOne(brandId);
        if (!brand) {
            throw new AppError("not founded brand", 404);
        }
        if (brand.createdBy != req.user._id && req.user.role != systemRoles.SUPER_ADMIN) {
            throw new AppError("you dont have permission to delete this brand", 403);
        }
        await this.brandRepository.deleteById(brandId);

        await this.productRepository.deleteMany({ brandId });
        const folder = this.cloudinaryOperations.buildFolder("Brands", brand.customId);
        await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
        await this.cloudinaryOperations.deleteFolder(folder);

        return { statusCode: 200, data: { message: "deleted done", brand } };
    }

    async getAllBrands() {
        const brands = await this.brandRepository.find().select('name slug logo subCategoryId categoryId');
        if (brands.length == 0) {
            throw new AppError("not founded brands", 404);
        }

        return { statusCode: 200, data: { message: "success", brands } };
    }

    async getOneBrand(req) {
        const { id } = req.params;
        const brand = await this.brandRepository.findByIdWithProducts(id);
        if (!brand) {
            throw new AppError("not founded brand", 404);
        }
        return { statusCode: 200, data: { message: "success", brand } };
    }

    async searchBrand(req) {
        const { searchKey } = req.query;
        const brands = await this.brandRepository
            .find({
                $or: [
                    { name: { $regex: searchKey, $options: "i" } },
                    { arName: { $regex: searchKey, $options: "i" } },
                ],
            })
            .select('name arName slug arSlug logo subCategoryId categoryId');
        if (brands.length == 0) {
            throw new AppError("brands not founded", 404);
        }
        return { statusCode: 200, data: { message: "success", brands } };
    }
}

export default BrandService;
