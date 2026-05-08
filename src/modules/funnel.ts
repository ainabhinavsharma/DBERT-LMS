/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as config from '../config.ts';
import { getDb, nowstr } from '../db.ts';
import * as auth from '../auth.ts';
import { sendApplicationReceivedEmail } from '../email_utils.ts';

const router = Router();

// Page routes
router.get('/', (req, res) => {
  res.render('index.html');
});

router.get('/apply', (req, res) => {
  res.render('apply.html');
});

router.get('/profile', (req, res) => {
  res.render('profile.html');
});

router.get('/mentor', (req, res) => {
  res.render('mentor.html');
});

// API routes
router.get('/jd/:domain', (req, res) => {
  const domain = auth.normalizeDomain(req.params.domain);
  if (!domain) return res.status(404).json({ status: 'error', message: 'Domain not found' });
  // Mock JD fetch
  res.json({ status: 'success', domain, jd: `Description for ${domain}` });
});

router.post('/check-email', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ status: 'error', message: 'Email required' });

  const db = getDb();
  const intern = db.prepare('SELECT * FROM intern_accounts WHERE email = ?').get(email) as any;
  if (!intern) {
    return res.json({ status: 'success', result: 'no_account' });
  }
  if (!intern.password_set) {
    return res.json({ status: 'success', result: 'no_password' });
  }
  res.json({ status: 'success', result: 'has_password' });
});

router.post('/apply', (req, res) => {
  const { name, email, phone, city, college, course, semester, year_of_passing, domain, why_join, portfolio, visitor_id } = req.body;
  
  const normDomain = auth.normalizeDomain(domain);
  if (!normDomain) return res.status(400).json({ status: 'error', message: 'Invalid domain' });

  const db = getDb();
  try {
    const info = db.prepare(`
      INSERT INTO applications (name, email, phone, city, college, course, semester, year_of_passing, domain, why_join, portfolio, visitor_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, email, phone, city, college, course, semester, year_of_passing, normDomain, why_join, portfolio, visitor_id);
    
    sendApplicationReceivedEmail(name, email, normDomain);
    
    res.json({ status: 'success', message: 'Application submitted!', application_id: info.lastInsertRowid });
  } catch (error: any) {
    if (error.code === 'SQLITE_CONSTRAINT') {
      return res.status(400).json({ status: 'error', message: 'You have already applied for this domain.' });
    }
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

router.post('/track-visit', (req, res) => {
  const { visitor_id, email, screen_res, timezone, language, device_type, referrer, path } = req.body;
  const ip = auth.getClientIp(req);
  const ua = req.headers['user-agent'] || '';

  const db = getDb();
  const existing = db.prepare('SELECT * FROM device_profiles WHERE visitor_id = ? ORDER BY id DESC LIMIT 1').get(visitor_id) as any;
  
  const visitCount = existing ? (existing.visit_count + 1) : 1;
  const isReturn = visitCount > 1 ? 1 : 0;
  
  const info = db.prepare(`
    INSERT INTO device_profiles (visitor_id, email, ip_address, user_agent, screen_res, timezone, language, device_type, referrer, is_return_visit, visit_count, path, last_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(visitor_id, email, ip, ua, screen_res, timezone, language, device_type, referrer, isReturn, visitCount, path, nowstr());

  const profile = { visit_count: visitCount, time_on_page: 0, referrer };
  const intentScore = auth.calculateIntentScore(profile);
  db.prepare('UPDATE device_profiles SET intent_score = ? WHERE id = ?').run(intentScore, info.lastInsertRowid);

  res.json({ status: 'success', intent_score: intentScore });
});

router.get('/status', (req, res) => {
  const email = req.query.email as string;
  if (!email) return res.status(400).json({ status: 'error', message: 'Email required' });

  const db = getDb();
  const apps = db.prepare('SELECT * FROM applications WHERE email = ?').all() as any[];
  const enrollment = db.prepare('SELECT * FROM enrollments WHERE email = ?').get(email) as any;

  res.json({
    status: 'success',
    found: apps.length > 0,
    applications: apps.map(app => ({
      id: app.id,
      name: app.name,
      domain: app.domain,
      app_status: app.status,
      mentor_note: app.mentor_note,
      created_at: app.created_at,
      relative_time: auth._relativeTime(app.created_at)
    })),
    enrollment: enrollment ? {
      domain: enrollment.domain,
      joining_date: enrollment.joining_date,
      batch_label: enrollment.batch_label,
      payment_status: enrollment.payment_status
    } : null
  });
});

export default router;
