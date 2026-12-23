import { scheduleJob } from 'node-schedule';
import moment from 'moment';
import logger from "../../config/logger.js";
import { CouponRepository } from "../../modules/coupon/coupon.repository.js";
import { UserRepository } from "../../modules/auth/user/user.repository.js";

export class CronService {
    constructor(
        couponRepository = new CouponRepository(),
        userRepository = new UserRepository()
    ) {
        this.couponRepository = couponRepository;
        this.userRepository = userRepository;
    }

    changeCouponStatus() {
        scheduleJob('* */60 * * * * *', async () => {
            const validCoupons = await this.couponRepository.find({ couponStatus: 'Valid' });
            logger.debug({ validCoupons }, "Loaded valid coupons for status check");
            for (const coupon of validCoupons) {
                logger.debug(
                    {
                        momentToDeat: moment(coupon.toDate),
                        now: moment(),
                        cron: moment(coupon.toDate).isBefore(moment()),
                    },
                    "Checking coupon expiry"
                );
                if (moment(coupon.toDate).isBefore(moment())) {
                    coupon.couponStatus = 'Expired';
                }
                await this.couponRepository.save(coupon);
            }
            logger.info("Cron changeCouponStatus() is running");
        });
    }

    removeNonConfirmedAccount() {
        scheduleJob('*/5 * * * *', async () => {
            try {
                const users = await this.userRepository.find({ isConfirmEmail: false });
                const deletedUsers = [];
                const now = new Date();
                const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60000); // Date 30 minutes ago

                for (const user of users) {
                    if (new Date(user.createdAt) < thirtyMinutesAgo) { // Compare with the date 30 minutes ago
                        await this.userRepository.findByIdAndDelete(user._id);
                        deletedUsers.push(user._id);
                    }
                }

                logger.info({ deletedCount: deletedUsers.length }, "Non-confirmed accounts cleanup completed");
            } catch (error) {
                logger.warn({ err: error }, "No non-confirmed accounts found.");
            }
        });
    }
}

export default CronService;
