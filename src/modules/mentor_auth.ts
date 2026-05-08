/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { sendStatusUpdateEmail } from '../email_utils.ts';

const router = Router();

const loginHandler = (req: any, res: any) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ status: 'error', message: 'Credentials required' });

  const db = getDb();
  const mentor = db.prepare('SELECT * FROM mentors WHERE email = ?').get(email) as any;
  if (!mentor || !mentor.password_hash) {
    return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }

  if (auth.hashPassword(password) !== mentor.password_hash) {
    return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }

  const token = auth.createSession(email, 'mentor');
  res.cookie('dbert_session', token, {
    httpOnly: true,
    maxAge: config.SESSION_DAYS * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });
  res.json({ status: 'success', message: 'Login successful.' });
};

router.get('/mentor/login', (req, res) => {
  res.render('mentor_login.html');
});

router.post('/mentor/login', loginHandler);
router.post('/mentorlogin', loginHandler);

router.get('/mentor/me', auth.requireRole('mentor'), (req: any, res) => {
  const user = req.user;
  const db = getDb();
  const mentor = db.prepare('SELECT * FROM mentors WHERE email = ?').get(user.email);
  res.json({ status: 'success', mentor });
});

router.get('/mentor/applications', auth.requireRole('mentor'), (req: any, res) => {
  const user = req.user;
  const db = getDb();
  const mentor = db.prepare('SELECT * FROM mentors WHERE email = ?').get(user.email) as any;
  const applications = db.prepare('SELECT * FROM applications WHERE mentor_email = ?').all(user.email);
  
  res.json({
    status: 'success',
    mentor: { id: mentor.id, name: mentor.name, email: mentor.email, domain: mentor.domain },
    applications
  });
});

router.post('/mentor/update-status', auth.requireRole('mentor'), (req: any, res) => {
  const { application_id, status, mentor_note } = req.body;
  if (!application_id || !status) return res.status(400).json({ status: 'error', message: 'Data required' });

  const db = getDb();
  const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(application_id) as any;
  if (!app) return res.status(404).json({ status: 'error', message: 'Application not found' });

  db.prepare('UPDATE applications SET status = ?, mentor_note = ?, reviewed_at = ?, updated_at = ? WHERE id = ?')
    .run(status, mentor_note || '', nowstr(), nowstr(), application_id);

  sendStatusUpdateEmail(app.name, app.email, app.domain, status, mentor_note);

  res.json({ status: 'success', message: 'Status updated.' });
});

router.get('/mentor/dashboard', auth.requireRole('mentor'), (req, res) => {
  res.render('mentor_dashboard.html');
});

export default router;
