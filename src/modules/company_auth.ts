/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb } from '../db.ts';
import * as config from '../config.ts';

const router = Router();

router.post('/company/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ status: 'error', message: 'Credentials required' });

  const db = getDb();
  const company = db.prepare('SELECT * FROM companies WHERE contact_email = ?').get(email) as any;
  if (!company || auth.hashPassword(password) !== company.password_hash) {
    return res.status(401).json({ status: 'error', message: 'Invalid credentials' });
  }

  const token = auth.createSession(email, 'company');
  res.cookie('dbert_session', token, {
    httpOnly: true,
    maxAge: config.SESSION_DAYS * 24 * 60 * 60 * 1000,
    sameSite: 'lax'
  });
  res.json({ status: 'success', message: 'Login successful.' });
});

router.get('/company/dashboard', auth.requireRole('company'), (req, res) => {
  res.render('company_dashboard.html');
});

export default router;
