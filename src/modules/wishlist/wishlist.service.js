import { AppError } from "../../core/index.js";
import { WishlistRepository } from "./wishlist.repository.js";
import { ProductRepository } from "../Products/product.repository.js";
import { BrandRepository } from "../Brands/brand.repository.js";

export class WishlistService {
    constructor() {
        this.wishlistRepository = new WishlistRepository();
        this.productRepository = new ProductRepository();
        this.brandRepository = new BrandRepository();
    }

    async addtoWishlist(req) {
        const userId = req.user._id;
        const { productId, brandId } = req.query;
        let product;
        let productsArray = [];
        let brand;
        let brandsArray = [];
        const wishlistObject = {};
        const userWishlist = await this.wishlistRepository.findOne({ userId });
        if (!userWishlist) {
            if (productId) {
                product = await this.productRepository.findById(productId);
                if (!product) {
                    throw new AppError('this product has been deleted', 404);
                }
                productsArray.push(product);
            }
            if (brandId) {
                brand = await this.brandRepository.findById(brandId);
                if (!brand) {
                    throw new AppError('this brand has been deleted', 404);
                }
                brandsArray.push(brand);
            }
            wishlistObject.userId = userId;
            wishlistObject.products = productsArray;
            wishlistObject.brands = brandsArray;
            const wishlist = await this.wishlistRepository.create(wishlistObject);
            if (!wishlist) {
                throw new AppError('wishlist not created', 400);
            }
            return { statusCode: 201, data: { message: 'wishlist created successfully', wishlist } };
        }
        if (productId) {
            product = await this.productRepository.findById(productId);
            if (!product) {
                throw new AppError('this product has been deleted', 404);
            }
            for (const newProduct of userWishlist.products) {
                if (newProduct.toString() == product._id.toString()) {
                    throw new AppError('this Product already added to wishlist one time', 409);
                }
            }
            userWishlist.products.push(product);
        }
        if (brandId) {
            brand = await this.brandRepository.findById(brandId);
            if (!brand) {
                throw new AppError('this brand has been deleted', 404);
            }
            for (const newBrand of userWishlist.brands) {
                if (newBrand.toString() == brand._id.toString()) {
                    throw new AppError('this brand already added to wishlist one time', 409);
                }
            }
            userWishlist.brands.push(brand);
        }

        await this.wishlistRepository.save(userWishlist);
        return { statusCode: 200, data: { message: 'added success', userWishlist } };
    }

    async removeProductFromWishlist(req) {
        const userId = req.user._id;
        const { productId } = req.params;
        const userWishlist = await this.wishlistRepository.findOne({ userId });
        if (!userWishlist) {
            throw new AppError('you do not have a wishlist', 404);
        }
        if (!productId) {
            throw new AppError('select product to remove it');
        }
        if (!userWishlist.products.length) {
            throw new AppError('not founded product to remove it', 404);
        }
        const productsLength = userWishlist.products.length;
        for (const product of userWishlist.products) {
            if (product.toString() == productId) {
                userWishlist.products.splice(userWishlist.products.indexOf(product), 1);
            }
        }
        if (userWishlist.products.length == productsLength) {
            throw new AppError('invalid product id', 400);
        }
        await this.wishlistRepository.save(userWishlist);
        return { statusCode: 200, data: { message: 'product removed successfully', userWishlist } };
    }

    async removeBrandFromWishlist(req) {
        const userId = req.user._id;
        const { brandId } = req.params;
        const userWishlist = await this.wishlistRepository.findOne({ userId });
        if (!userWishlist) {
            throw new AppError('you do not have a wishlist', 404);
        }
        if (!brandId) {
            throw new AppError('select brand to remove it');
        }

        if (!userWishlist.brands.length) {
            throw new AppError('not founded brands to remove it', 404);
        }
        const brandsLength = userWishlist.brands.length;
        for (const brand of userWishlist.brands) {
            if (brand.toString() == brandId) {
                userWishlist.brands.splice(userWishlist.brands.indexOf(brand), 1);
            }
        }
        if (userWishlist.brands.length == brandsLength) {
            throw new AppError('invalid brand id', 400);
        }

        await this.wishlistRepository.save(userWishlist);
        return { statusCode: 200, data: { message: 'brand removed successfully', userWishlist } };
    }

    async removeAllWishlistProducts(req) {
        const userId = req.user._id;
        const wishlist = await this.wishlistRepository.findOne({ userId });
        if (!wishlist) {
            throw new AppError('you do not have a wishlist to remove from it', 404);
        }
        if (!wishlist.products.length) {
            throw new AppError('no products to remove it', 400);
        }
        wishlist.products = [];
        await this.wishlistRepository.save(wishlist);
        return { statusCode: 200, data: { message: 'products removed successfully' } };
    }

    async removeAllWishlistBrands(req) {
        const userId = req.user._id;
        const wishlist = await this.wishlistRepository.findOne({ userId });
        if (!wishlist) {
            throw new AppError('you do not have a wishlist to remove from it', 404);
        }
        if (!wishlist.brands.length) {
            throw new AppError('no brands to remove it', 400);
        }
        wishlist.brands = [];
        await this.wishlistRepository.save(wishlist);
        return { statusCode: 200, data: { message: 'brands removed successfully' } };
    }

    async getAllWishlistProducts(req) {
        const userId = req.user._id;
        const wishlist = await this.wishlistRepository.findOne({ userId });
        if (!wishlist || !wishlist.products.length) {
            throw new AppError('you may not have a wishlist or not have products in it', 404);
        }

        for (const product of wishlist.products) {
            if (!await this.productRepository.findById(product)) {
                wishlist.products.splice(wishlist.products.indexOf(product), 1);
            }
        }
        await this.wishlistRepository.save(wishlist);

        const products = await this.productRepository
            .find({ _id: { $in: wishlist.products } })
            .select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId')
            .populate([
                {
                    path: 'brandId',
                    select: 'name logo'
                },
                {
                    path: 'categoryId',
                    select: 'name image'
                },
                {
                    path: 'subCategoryId',
                    select: 'name image'
                }
            ]);
        if (!products.length) {
            throw new AppError('products may be deleted', 400);
        }
        return { statusCode: 200, data: { message: 'success', wishlistProducts: products } };
    }

    async getAllWishlistBrands(req) {
        const userId = req.user._id;
        const wishlist = await this.wishlistRepository.findOne({ userId });
        if (!wishlist || !wishlist.brands.length) {
            throw new AppError('you may not have a wishlist or not have brands in it', 404);
        }
        for (const brand of wishlist.brands) {
            if (!await this.brandRepository.findById(brand)) {
                wishlist.brands.splice(wishlist.brands.indexOf(brand), 1);
            }
        }
        await this.wishlistRepository.save(wishlist);
        const brands = await this.brandRepository.find({ _id: { $in: wishlist.brands } }).select('name logo');
        if (!brands.length) {
            throw new AppError('brands may be deleted', 400);
        }
        return { statusCode: 200, data: { message: 'success', wishlistBrands: brands } };
    }
}

export default WishlistService;
