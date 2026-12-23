import Stripe from "stripe";

export class PaymentService {
  constructor(paymentProvider) {
    this.paymentProvider = new paymentProvider();
  }

  pay(data) {
    return this.paymentProvider.processPayment(data);
  }
}

export class StripePayment {
  constructor() {
    this.stripeConfig = new Stripe(process.env.STRIPE_SECRET_KEY);
    this.mode = "payment";
    this.success_url = process.env.SUCCESS_REDIRECTION_URL;
    this.cancel_url = process.env.CANCEL_REDIRECTION_URL;
  }

  async processPayment({
    payment_method_types = ["card"],
    customer_email = "",
    metadata = {},
    discounts = [],
    line_items = [],
    token
  }) {
    const paymentData = await this.stripeConfig.checkout.sessions.create({
      payment_method_types,
      mode:this.mode,
      customer_email,
      metadata,
      success_url:`${this.success_url}/${token}`,
      cancel_url:`${this.cancel_url}/${token}`,
      discounts,
      line_items,
    });
    return paymentData;
  }
}
