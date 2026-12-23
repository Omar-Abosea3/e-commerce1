import Stripe from "stripe";

export class PaymentService {
    constructor(paymentProvider) {
        this.paymentProvider = new paymentProvider();
    }

    pay(data) {
        return this.paymentProvider.processPayment(data);
    }

    createCoupon(couponData) {
        return this.paymentProvider.createCoupon(couponData);
    }

    createOrderSession(orderSessionData) {
        return this.pay(orderSessionData);
    }
}

export class StripePayment {
    constructor() {
        this.stripeConfig = null;
        this.mode = "payment";
    }

    getStripeClient() {
        if (!this.stripeConfig) {
            this.stripeConfig = new Stripe(process.env.STRIPE_SECRET_KEY);
        }
        return this.stripeConfig;
    }

    async createCoupon({ isPercentage, isFixedAmount, couponAmount }) {
        let coupon;
        if (isPercentage) {
            coupon = await this.getStripeClient().coupons.create({
                percent_off: couponAmount,
            });
        }
        if (isFixedAmount) {
            coupon = await this.getStripeClient().coupons.create({
                amount_off: couponAmount * 100,
                currency: "EGP",
            });
        }
        return coupon;
    }

    async processPayment({
        payment_method_types = ["card"],
        mode = this.mode,
        customer_email = "",
        metadata = {},
        discounts = [],
        line_items = [],
        token,
        success_url,
        cancel_url,
    }) {
        const paymentData = await this.getStripeClient().checkout.sessions.create({
            payment_method_types,
            mode,
            customer_email,
            metadata,
            success_url: success_url || `${process.env.SUCCESS_REDIRECTION_URL}/${token}`,
            cancel_url: cancel_url || `${process.env.CANCEL_REDIRECTION_URL}/${token}`,
            discounts,
            line_items,
        });
        return paymentData;
    }

    async createCheckoutSession(data) {
        return this.processPayment(data);
    }
}

export default PaymentService;
