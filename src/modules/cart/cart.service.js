import { AppError } from "../../core/index.js";
import { CartRepository } from "./cart.repository.js";
import { ProductRepository } from "../Products/product.repository.js";

export class CartService {
    constructor() {
        this.cartRepository = new CartRepository();
        this.productRepository = new ProductRepository();
    }

    async addToCart(req) {
        const userId = req.user._id;
        const { productId, quantity } = req.body;
        const myProduct = await this.productRepository.findOne({ _id: productId, stok: { $gte: quantity } });
        if (!myProduct) {
            throw new AppError('invalid product or not suitable product quantity', 400);
        }
        // lean() => with find only and convert PSON to Object
        const userCart = await this.cartRepository.findOneLean({ userId });
        if (userCart) {
            // update quantity .
            let isProductExist = false;
            userCart.products.find((product) => {
                if (product.productId.toString() == productId) {
                    isProductExist = true;
                    if (product.quantity + quantity > myProduct.stok) {
                        throw new AppError(`this quantity not available now the available quantity is ${myProduct.stok}`, 400);
                    }
                    product.quantity += quantity;
                    product.totalProductPrice += quantity * myProduct.priceAfterDiscount;
                }
            });
            if (!isProductExist) {
                userCart.products.push({
                    productId,
                    quantity: quantity,
                    totalProductPrice: quantity * myProduct.priceAfterDiscount,
                });
            }
            let supTotal = 0;
            for (const product of userCart.products) {
                const productExists = await this.productRepository.findById(product.productId);
                supTotal += (productExists.priceAfterDiscount * product.quantity) || 0;
            }
            const newCart = await this.cartRepository.findOneAndUpdate(
                { userId },
                { products: userCart.products, supTotal },
                { new: true }
            );
            return { statusCode: 200, data: { message: "done", newCart } };
        }
        const totalProductPrice = myProduct.priceAfterDiscount * quantity;
        const cartObject = {
            userId,
            products: [{ productId, quantity, totalProductPrice }],
            supTotal: myProduct.priceAfterDiscount * quantity,
        };
        const cart = await this.cartRepository.create(cartObject);
        myProduct.stok -= quantity;
        await this.productRepository.save(myProduct);
        return { statusCode: 200, data: { message: 'done', cart } };
    }

    async removeFromCart(req) {
        const userId = req.user._id;
        const { productId } = req.body;
        const findProduct = await this.productRepository.findById(productId);
        if (!findProduct) {
            throw new AppError('this product has been removed from data', 404);
        }
        const userCart = await this.cartRepository.findOne({ userId });
        if (!userCart) {
            throw new AppError('this user cart is empty', 404);
        }
        let supTotal = userCart.supTotal;
        if (!userCart.products.length) {
            throw new AppError('not founded product for remove it');
        }
        userCart.products.forEach((product) => {
            if (product.productId == productId) {
                userCart.products.splice(userCart.products.indexOf(product), 1);
                supTotal -= findProduct.priceAfterDiscount * product.quantity;
            }
        });
        await this.cartRepository.save(userCart);
        const newCart = await this.cartRepository.findOneAndUpdate(
            { userId },
            { products: userCart.products, supTotal },
            { new: true }
        );
        return { statusCode: 200, data: { message: 'removed', newCart } };
    }

    async increamentCounter(req) {
        const userId = req.user._id;
        const defaultQuantity = 1;
        const { productId, quantity } = req.body;
        const myProduct = await this.productRepository.findOne({
            _id: productId,
            stok: { $gte: quantity || defaultQuantity },
        });
        if (!myProduct) {
            throw new AppError('invalid product or not suitable product quantity', 400);
        }
        const userCart = await this.cartRepository.findOneLean({ userId });
        if (!userCart) {
            throw new AppError('not founded cart for this user');
        }
        let supTotal = userCart.supTotal;
        userCart.products.forEach((product) => {
            if (productId == product.productId) {
                if (product.quantity + (quantity || defaultQuantity) > myProduct.stok) {
                    throw new AppError(`this quantity not available now the available quantity is ${myProduct.stok}`, 400);
                }
                product.quantity += (quantity || defaultQuantity);
                supTotal += myProduct.priceAfterDiscount * (quantity || defaultQuantity);
                product.totalProductPrice += myProduct.priceAfterDiscount * (quantity || defaultQuantity);
            }
        });
        const newCart = await this.cartRepository.findOneAndUpdate(
            { userId },
            { products: userCart.products, supTotal },
            { new: true }
        );
        return { statusCode: 200, data: { message: "done", newCart } };
    }

    async dicreamentCounter(req) {
        const userId = req.user._id;
        const defaultQuantity = 1;
        const { productId, quantity } = req.body;
        const userCart = await this.cartRepository.findOneLean({ userId });
        if (!userCart) {
            throw new AppError('not founded cart for this user');
        }
        const myProduct = await this.productRepository.findOne({
            _id: productId,
            stok: { $gte: quantity || defaultQuantity },
        });
        if (!myProduct) {
            throw new AppError('invalid product or not suitable product quantity', 400);
        }

        let supTotal = userCart.supTotal;
        let removedProduct = false;
        userCart.products.forEach((product) => {
            if (productId == product.productId) {
                const change = quantity || defaultQuantity;
                if (product.quantity - change < 0) {
                    throw new AppError('invalid quantity');
                }
                if (product.quantity - change == 0) {
                    userCart.products.splice(userCart.products.indexOf(product), 1);
                    removedProduct = true;
                    return;
                }
                product.quantity -= change;
                supTotal -= myProduct.priceAfterDiscount * change;
                product.totalProductPrice -= myProduct.priceAfterDiscount * change;
            }
        });
        const newCart = await this.cartRepository.findOneAndUpdate(
            { userId },
            { products: userCart.products, supTotal },
            { new: true }
        );
        if (removedProduct) {
            throw new AppError('you removed your product from cart', 400);
        }
        return { statusCode: 200, data: { message: "done", newCart } };
    }

    async deleteCart(req) {
        const userId = req.user._id;
        const userCart = await this.cartRepository.findOneAndDelete({ userId });
        if (!userCart) {
            throw new AppError("cart is empty", 404);
        }
        for (const product of userCart.products) {
            const findProduct = await this.productRepository.findById(product.productId);
            if (!findProduct) {
                throw new AppError('this product has been removed from data', 404);
            }
            findProduct.stok += product.quantity;
            await this.productRepository.save(findProduct);
        }
        return { statusCode: 200, data: { message: "cart deleted success" } };
    }

    async getUserCart(req) {
        const userId = req.user._id;
        const userCart = await this.cartRepository.findOne({ userId });
        if (!userCart) {
            throw new AppError('your cart is empty', 400);
        }
        if (userCart.products.length) {
            for (const product of userCart.products) {
                if (!await this.productRepository.findById(product.productId)) {
                    userCart.products.splice(userCart.products.indexOf(product), 1);
                    userCart.supTotal -= product.totalProductPrice;
                }
            }
            await this.cartRepository.save(userCart);
        }
        if (!userCart.products.length) {
            return { statusCode: 200, data: { message: 'your cart is empty' } };
        }
        const ids = [];
        for (const id of userCart.products) {
            ids.push(id.productId);
        }

        const products = await this.productRepository
            .find({ _id: { $in: ids } })
            .populate({
                path: 'brandId',
                select: 'name logo',
            })
            .select('title colors sizes price priceAfterDiscount brandId images categoryId subCategoryId');
        const cartProducts = [];
        for (const product of products) {
            for (const cartProduct of userCart.products) {
                if (product._id.toString() == cartProduct.productId.toString()) {
                    cartProducts.push({
                        product,
                        quantity: cartProduct.quantity,
                        totalProductPrice: cartProduct.totalProductPrice,
                    });
                }
            }
        }

        return {
            statusCode: 200,
            data: {
                message: 'success',
                cartProducts,
                supTotal: userCart.supTotal,
                _id: userCart._id,
            },
        };
    }
}

export default CartService;
