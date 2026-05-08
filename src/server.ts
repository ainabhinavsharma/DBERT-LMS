/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import ejs from 'ejs';
import * as config from './config.ts';
import { initDb } from './db.ts';

// Modules
import funnelRouter from './modules/funnel.ts';
import internAuthRouter from './modules/intern_auth.ts';
import mentorAuthRouter from './modules/mentor_auth.ts';
import companyAuthRouter from './modules/company_auth.ts';
import adminRouter from './modules/admin.ts';
import economyRouter from './modules/economy.ts';
import lmsRouter from './modules/lms.ts';
import tasksRouter from './modules/tasks.ts';
import attendanceRouter from './modules/attendance.ts';
import skillsRouter from './modules/skills.ts';
import taskQueueRouter from './modules/task_queue.ts';
import portfolioRouter from './modules/portfolio.ts';
import tutorialsRouter from './modules/tutorials.ts';
import aiCopilotRouter from './modules/ai_copilot.ts';
import mentorToolsRouter from './modules/mentor_tools.ts';
import companiesRouter from './modules/companies.ts';
import eventsRouter from './modules/events.ts';
import referralsRouter from './modules/referrals.ts';
import analyticsRouter from './modules/analytics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  // Initialize DB
  initDb();

  // Middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  // Templates
  app.engine('html', ejs.renderFile);
  app.set('view engine', 'html');
  app.set('views', path.join(__dirname, '../views'));

  // Static files
  app.use(express.static(path.join(__dirname, '../public')));

  // Jinja2 Global injection equivalent
  app.use((req, res, next) => {
    res.locals.ADSENSE_PUBLISHER_ID = config.ADSENSE_PUBLISHER_ID;
    res.locals.PAYMENT_PROVIDER = config.PAYMENT_PROVIDER;
    res.locals.UPI_ID = config.UPI_ID;
    res.locals.UPI_AMOUNT = config.UPI_AMOUNT;
    res.locals.BATCH_LABEL = config.BATCH_LABEL;
    next();
  });

  // Routes
  app.use('/internship', funnelRouter);
  app.use('/internship', internAuthRouter);
  app.use('/internship', mentorAuthRouter);
  app.use('/internship', companyAuthRouter);
  app.use('/internship', economyRouter);
  app.use('/internship', lmsRouter);
  app.use('/internship', tasksRouter);
  app.use('/internship', attendanceRouter);
  app.use('/internship', skillsRouter);
  app.use('/internship', taskQueueRouter);
  app.use('/internship', portfolioRouter);
  app.use('/internship', tutorialsRouter);
  app.use('/internship', aiCopilotRouter);
  app.use('/internship', mentorToolsRouter);
  app.use('/internship', companiesRouter);
  app.use('/internship', eventsRouter);
  app.use('/internship', referralsRouter);
  app.use('/internship', analyticsRouter);
  app.use('/internship/admin', adminRouter);

  // Root redirect
  app.get('/', (req, res) => res.redirect('/internship/'));

  // Error handlers
  app.use((req, res) => {
    if (req.accepts('html')) {
      res.status(404).send('404 Not Found');
      return;
    }
    res.status(404).json({ status: 'error', message: 'Not Found' });
  });

  app.use((err: any, req: any, res: any, next: any) => {
    console.error(err.stack);
    res.status(500).json({ status: 'error', message: 'Internal Server Error' });
  });

  return app;
}

const PORT = 3000;
const app = createApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`DBERT LMS v2.2 starting on http://0.0.0.0:${PORT}`);
});
