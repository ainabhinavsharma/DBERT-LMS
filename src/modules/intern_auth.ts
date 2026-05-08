/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';

const router = Router();

// BOTH legacy and spec login routes
const loginHandler = (req: any, res: any) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ status: 'error', message: 'Credentials required' });

  const db = getDb();
  const intern = db.prepare('SELECT * FROM intern_accounts WHERE email = ?').get(email) as any;
  if (!intern || !intern.password_hash) {
    return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }

  if (auth.hashPassword(password) !== intern.password_hash) {
    return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }

  const token = auth.createSession(email, 'intern');
  res.cookie('dbert_session', token, {
    httpOnly: true,
    maxAge: config.SESSION_DAYS * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });
  res.json({ status: 'success', message: 'Login successful.' });
};

router.get('/intern/login', (req, res) => {
  res.render('intern_login.html');
});

router.post('/intern/login', loginHandler);
router.post('/internlogin', loginHandler);

router.post('/logout', (req, res) => {
  const token = auth.getSessionTokenFromRequest(req);
  if (token) auth.invalidateSession(token);
  res.clearCookie('dbert_session');
  res.json({ status: 'success', message: 'Logged out.' });
});

router.get('/intern/me', (req, res) => {
  const intern = auth.getInternFromSession(req);
  if (!intern) return res.status(401).json({ status: 'error', message: 'Unauthorized' });

  const db = getDb();
  const apps = db.prepare('SELECT * FROM applications WHERE email = ?').all();
  const enrollment = db.prepare('SELECT * FROM enrollments WHERE email = ?').get(intern.email);

  res.json({
    status: 'success',
    intern: {
      name: intern.name,
      email: intern.email,
      phone: intern.phone,
      city: intern.city,
      college: intern.college,
      course: intern.course,
      semester: intern.semester,
      year_of_passing: intern.year_of_passing,
      domain: intern.domain
    },
    applications: apps,
    enrollment: enrollment || null,
    batch_start_date: config.BATCH_START_DATE,
    upi_id: config.UPI_ID,
    upi_amount: config.UPI_AMOUNT
  });
});

router.get('/intern/dashboard', auth.requireRole('intern'), (req, res) => {
  res.render('intern_dashboard.html');
});

router.post('/set-password', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ status: 'error', message: 'Data required' });

  const db = getDb();
  const intern = db.prepare('SELECT * FROM intern_accounts WHERE email = ?').get(email) as any;
  if (!intern) return res.status(404).json({ status: 'error', message: 'Intern not found' });
  
  if (intern.password_set) return res.status(400).json({ status: 'error', message: 'Password already set' });

  db.prepare('UPDATE intern_accounts SET password_hash = ?, password_set = 1, updated_at = ? WHERE email = ?')
    .run(auth.hashPassword(password), nowstr(), email);

  res.json({ status: 'success', message: 'Password set successfully.' });
});

router.post('/enroll', auth.requireRole('intern'), (req: any, res) => {
  // In a real app, handle file upload here. 
  // For now, we'll assume the client sends the filename or we mock it.
  const { payment_screenshot } = req.body;
  const intern = (req as any).user;

  const db = getDb();
  const application = db.prepare('SELECT * FROM applications WHERE email = ? ORDER BY id DESC LIMIT 1').get(intern.email) as any;
  
  try {
    db.prepare(`
      INSERT OR REPLACE INTO enrollments (application_id, timestamp, name, email, phone, city, college, course, semester, year_of_passing, domain, payment_screenshot, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      application?.id || null, 
      nowstr(), 
      intern.name, 
      intern.email, 
      intern.phone, 
      intern.city, 
      intern.college, 
      intern.course, 
      intern.semester, 
      intern.year_of_passing, 
      intern.domain, 
      payment_screenshot || 'mock_screenshot.png',
      nowstr()
    );
    res.json({ status: 'success', message: 'Enrollment submitted for verification.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to submit enrollment.' });
  }
});

export default router;
