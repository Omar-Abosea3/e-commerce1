import './src/config/env.js';
import express from 'express';
import bootstrap from './src/index.router.js';
import logger from './src/config/logger.js';
import { CronService } from './src/services/cron/cron.service.js';
const app = express();
const port = parseInt(process.env.PORT) || 5000;
const cronService = new CronService();
cronService.changeCouponStatus();
cronService.removeNonConfirmedAccount();
bootstrap(app , express);
app.listen(port, () => {
    logger.info({ port }, "Server is running");
});
