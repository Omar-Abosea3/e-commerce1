import { nanoid } from 'nanoid';
import { AppError } from "../../core/index.js";
import { EmailService } from "../../services/email/email.service.js";
import { CouponValidator } from "../../services/coupon/couponValidation.service.js";
import { PaymentService, StripePayment } from "../../services/payment/payment.service.js";
import { CloudinaryOperations } from "../../services/cloudinary/cloudinary.service.js";
import { TokenService } from "../../services/auth/token.service.js";
import { OrderRepository } from "./order.repository.js";
import { CartRepository } from "../cart/cart.repository.js";
import { CouponRepository } from "../coupon/coupon.repository.js";
import { ProductRepository } from "../Products/product.repository.js";

export class OrderService {
    constructor() {
        this.orderRepository = new OrderRepository();
        this.cartRepository = new CartRepository();
        this.couponRepository = new CouponRepository();
        this.productRepository = new ProductRepository();
        this.couponValidator = new CouponValidator(this.couponRepository);
        this.emailService = new EmailService();
        this.paymentService = new PaymentService(StripePayment);
        this.cloudinaryOperations = new CloudinaryOperations();
        this.tokenService = new TokenService();
    }

    async validateCoupon(couponCode, userId) {
        const coupon = await this.couponRepository
            .findOne({ couponCode })
            .select("isPercentage isFixedAmount couponAmount couponAssignedtoUsers");
        const isCouponValidResult = await this.couponValidator.validate({ couponCode, userId });
        if (isCouponValidResult !== true) {
            throw new AppError(isCouponValidResult.msg, 400);
        }
        return coupon;
    }

    calculatePaidAmount(coupon, supTotal, checkAmount, errorMessage) {
        let paidAmount = 0;
        if (coupon?.isPercentage) {
            if ((coupon.couponAmount / 100) * checkAmount > checkAmount) {
                throw new AppError(errorMessage, 400);
            }
            paidAmount = supTotal - (supTotal * (coupon.couponAmount || 0)) / 100;
        } else if (coupon?.isFixedAmount) {
            if (coupon.couponAmount > checkAmount) {
                throw new AppError(errorMessage, 400);
            }
            paidAmount = supTotal - coupon.couponAmount;
        } else {
            paidAmount = supTotal;
        }
        return paidAmount;
    }

    async createPaymentSession({ order, coupon, userEmail }) {
        let orderSession;
        if (order.paymentMethod == 'card') {
            let couponId;
            if (coupon) {
                const stripeCoupon = await this.paymentService.createCoupon({
                    isPercentage: coupon.isPercentage,
                    isFixedAmount: coupon.isFixedAmount,
                    couponAmount: coupon.couponAmount,
                });
                couponId = stripeCoupon.id;
            }
            const token = this.tokenService.sign({ orderId: order._id }, process.env.ORDER_TOKEN);
            orderSession = await this.paymentService.pay({
                payment_method_types: [order.paymentMethod],
                mode: 'payment',
                customer_email: userEmail,
                metadata: { orderId: order._id.toString() },
                success_url: `https://tradly-front.vercel.app/#/payment-success/${token}`,
                cancel_url: `https://tradly-front.vercel.app/#/payment-cancel/${token}`,
                line_items: order.products.map((product) => {
                    return {
                        price_data: {
                            currency: 'EGP',
                            product_data: {
                                name: product.title,
                            },
                            unit_amount: product.price * 100, // to convert from usd
                        },
                        quantity: product.quantity, // quantity of product
                    };
                }),
                discounts: couponId ? [{ coupon: couponId }] : [],
            });
        }
        return orderSession;
    }

    async increaseCouponUsage(coupon, userId) {
        if (coupon) {
            for (const user of coupon.couponAssignedtoUsers) {
                if (user.userId.toString() == userId.toString()) {
                    user.usageCount += 1;
                }
            }
            await this.couponRepository.save(coupon);
        }
    }

    async cleanupOutOfStockProducts(order) {
        const productIds = [];
        for (const product of order.products) {
            productIds.push(product.productId);
        }
        const deletedProducts = await this.productRepository.findOutOfStockByIdsWithRelations(productIds);

        if (deletedProducts.length) {
            await this.productRepository.deleteOutOfStockByIds(productIds);
            for (const deletedProduct of deletedProducts) {
                const folder = `${process.env.PROJECT_FOLDER}/Categories/${deletedProduct.categoryId.customId}/Subcategory/${deletedProduct.subCategoryId.customId}/Brand/${deletedProduct.brandId.customId}/Products/${deletedProduct.customId}`;
                await this.cloudinaryOperations.deleteResourcesByPrefix(folder);
                await this.cloudinaryOperations.deleteFolder(folder);
            }
        }
    }

    async createOrder(req) {
        const userId = req.user._id;
        const { productId } = req.params;
        const {
            quantity,
            address,
            phoneNumbers,
            paymentMethod,
            couponCode,
            city,
            state,
        } = req.body;

        // ===================== coupon check =================
        let coupon;
        if (couponCode) {
            coupon = await this.validateCoupon(couponCode, userId);
        }

        // ==================== product check ================
        const products = [];
        const isProductValid = await this.productRepository.findOne({
            _id: productId,
            stok: { $gte: quantity },
        });
        if (!isProductValid) {
            throw new AppError("invalid product please check your quantity", 404);
        }
        const productObject = {
            productId,
            quantity,
            title: isProductValid.title,
            price: isProductValid.priceAfterDiscount,
            finalPrice: isProductValid.priceAfterDiscount * quantity,
            images: isProductValid.images,
        };
        products.push(productObject);

        const supTotal = productObject.finalPrice;
        // ============= paidAmount ==============
        const paidAmount = this.calculatePaidAmount(
            coupon,
            supTotal,
            isProductValid.priceAfterDiscount,
            'please select another product'
        );

        // ============== order status ============
        let orderStatus;
        paymentMethod == "cash"
            ? (orderStatus = "placed")
            : (orderStatus = "pending");

        const orderObject = {
            userId,
            productId,
            address,
            phoneNumbers,
            orderStatus,
            paymentMethod,
            supTotal,
            products,
            paidAmount,
            couponId: coupon?._id,
        };

        const order = await this.orderRepository.create(orderObject);
        if (!order) {
            throw new AppError("order not created", 400);
        }
        // ====================== payment ========================
        const orderSession = await this.createPaymentSession({ order, coupon, userEmail: req.user.email });
        // increase usageCountForCoupon
        await this.increaseCouponUsage(coupon, userId);
        // decrease product stock
        const productExist = await this.productRepository.findById(productId);
        productExist.stok -= quantity;
        productExist.save();
        // remove Product From Cart.
        const userCart = await this.cartRepository.findOne({ userId });
        if (userCart) {
            userCart.products.find(async (userCartProduct) => {
                if (userCartProduct.productId == productId) {
                    userCart.products.splice(
                        userCart.products.indexOf(userCartProduct),
                        1
                    );
                    userCart.supTotal -=
                        userCartProduct.quantity * isProductValid.priceAfterDiscount;
                }
            });
            await this.cartRepository.save(userCart);
        }

        const orderCode = `${req.user.userName}_${nanoid(3)}`;
        const orderInvoice = {
            items: order.products,
            supTotal: order.supTotal,
            paidAmount: order.paidAmount,
            orderCode,
            date: order.createdAt,
            shipping: {
                name: req.user.userName,
                address: order.address,
                city,
                state,
                country: "Egypt",
            },
        };
        // const orderQr = await qrCodeFunction({
        //   data: { orderId: order._id, products: order.products },
        // });
        // await createInvoice(orderInvoice, `${orderCode}.pdf`);
        await this.emailService.sendEmail({
            to: req.user.email,
            subject: "Order Confirmation",
            html: "<h1>please find your invoice below</h1>",
            // attachments: [
            //   {
            //     path: `./Files/${orderCode}.pdf`,
            //   },
            // ],
        });
        if (orderSession) {
            return { statusCode: 201, data: { message: "done", order, checkOutLink: orderSession.url } };
        }
        return { statusCode: 201, data: { message: "done", order } };
    }

    async fromCartToOrder(req) {
        const userId = req.user._id;
        const { cartId } = req.params;
        const { address, phoneNumbers, paymentMethod, couponCode, city, state } = req.body;
        const cart = await this.cartRepository.findById(cartId);
        if (!cart || !cart.products.length) {
            throw new AppError("please fill your cart first", 400);
        }
        let coupon;
        if (couponCode) {
            coupon = await this.validateCoupon(couponCode, userId);
        }
        let supTotal = cart.supTotal;

        const paidAmount = this.calculatePaidAmount(
            coupon,
            supTotal,
            cart.supTotal,
            'please select another cart or add additional products'
        );

        let orderStatus;
        paymentMethod == "cash"
            ? (orderStatus = "placed")
            : (orderStatus = "pending");
        const orderProducts = [];
        for (const product of cart.products) {
            const productExist = await this.productRepository.findById(product.productId);
            if (!productExist) {
                throw new AppError('your cart may include deleted products', 404);
            }
            orderProducts.push({
                productId: product.productId,
                quantity: product.quantity,
                title: productExist.title,
                price: productExist.priceAfterDiscount,
                finalPrice: productExist.priceAfterDiscount * product.quantity,
                images: productExist.images,
            });
        }
        const orderObject = {
            userId,
            address,
            phoneNumbers,
            orderStatus,
            paymentMethod,
            supTotal,
            products: orderProducts,
            paidAmount,
            couponId: coupon?._id,
        };
        const order = await this.orderRepository.create(orderObject);
        if (!order) {
            throw new AppError("order not created", 400);
        }
        const orderSession = await this.createPaymentSession({ order, coupon, userEmail: req.user.email });
        await this.increaseCouponUsage(coupon, userId);
        for (const product of cart.products) {
            const isProductExist = await this.productRepository.findById(product.productId);
            isProductExist.stok -= product.quantity;
            await this.productRepository.save(isProductExist);
        }
        cart.products = [];
        cart.supTotal = 0;
        await this.cartRepository.save(cart);

        const orderCode = `${req.user.userName}_${nanoid(3)}`;
        const orderInvoice = {
            items: order.products,
            supTotal: order.supTotal,
            paidAmount: order.paidAmount,
            orderCode,
            date: order.createdAt,
            shipping: {
                name: req.user.userName,
                address: order.address,
                city,
                state,
                country: "Egypt",
            },
        };
        // const orderQr = await qrCodeFunction({
        //   data: { orderId: order._id, products: order.products },
        // });
        // await createInvoice(orderInvoice, `${orderCode}.pdf`);
        await this.emailService.sendEmail({
            to: req.user.email,
            subject: "Order Confirmation",
            html: "<h1>please find your invoice below</h1>",
            // attachments: [
            //   {
            //     path: `./Files/${orderCode}.pdf`,
            //   },
            // ],
        });
        if (orderSession) {
            return { statusCode: 201, data: { message: "done", order, checkOutLink: orderSession.url } };
        }
        return { statusCode: 201, data: { message: "done", order } };
    }

    async successPayment(req) {
        const { token } = req.query;
        const decodedData = this.tokenService.verify(token, process.env.ORDER_TOKEN);
        const order = await this.orderRepository.findOne({ _id: decodedData.orderId, orderStatus: 'pending' });
        if (!order) {
            throw new AppError('invalid orderId', 400);
        }
        await this.cleanupOutOfStockProducts(order);
        order.orderStatus = 'confirmed';
        await this.orderRepository.save(order);
        return { statusCode: 200, data: { message: 'confirmed', order } };
    }

    async cancelPayment(req) {
        const { token } = req.query;
        const decodedData = this.tokenService.verify(token, process.env.ORDER_TOKEN);
        const order = await this.orderRepository.findOne({ _id: decodedData.orderId });
        if (!order) {
            throw new AppError('invalid orderId', 400);
        }

        // ============ approch one  status = canceled ========
        order.orderStatus = 'canceled';
        await this.orderRepository.save(order);
        // ========== undo products stock + coupon =======

        for (const product of order.products) {
            const findProduct = await this.productRepository.findById(product.productId);
            findProduct.stok += product.quantity;
            await this.productRepository.save(findProduct);
        }

        if (order.couponId) {
            const coupon = await this.couponRepository.findById(order.couponId);
            if (!coupon) {
                throw new AppError('this coupon is not founded', 404);
            }
            coupon.couponAssignedtoUsers.map((ele) => {
                if (ele.userId.toString() == order.userId.toString()) {
                    ele.usageCount -= 1;
                }
            });

            await this.couponRepository.save(coupon);
        }
        // =========== approch tow : delete order ========
        await this.orderRepository.deleteById(decodedData.orderId);
        return { statusCode: 200, data: { message: 'canceled', order } };
    }

    async deliverOrder(req) {
        const { orderId } = req.query;
        const order = await this.orderRepository.findOneAndUpdate(
            {
                _id: orderId,
                orderStatus: { $nin: ['deliverd', 'canceled', 'pending', 'rejected'] },
            },
            {
                orderStatus: 'deliverd',
            },
            {
                new: true,
            }
        );
        if (!order) {
            throw new AppError('invalid order', 404);
        }
        await this.cleanupOutOfStockProducts(order);
        return { statusCode: 200, data: { message: 'order deliverd successfully', order } };
    }

    async getAllUserProducts(req) {
        const userId = req.user._id;
        const orders = await this.orderRepository.find({ userId, orderStatus: { $ne: 'canceled' } });
        if (!orders.length) {
            throw new AppError('you don’t have orders history', 404);
        }
        return { statusCode: 200, data: { message: "success", orders } };
    }
}

export default OrderService;
