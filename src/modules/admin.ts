/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';

const router = Router();

// Middleware to check ADMIN_KEY
router.use((req, res, next) => {
  if (!auth.isAdminRequest(req)) {
    return res.status(401).json({ status: 'error', message: 'Unauthorized admin access' });
  }
  next();
});

router.get('/', (req, res) => {
  res.render('admin.html');
});

router.get('/stats', (req, res) => {
  const db = getDb();
  const apps = db.prepare('SELECT COUNT(*) as count FROM applications').get() as any;
  const enrs = db.prepare('SELECT COUNT(*) as count FROM enrollments').get() as any;
  const mentors = db.prepare('SELECT COUNT(*) as count FROM mentors').get() as any;
  const users = db.prepare('SELECT COUNT(*) as count FROM intern_accounts').get() as any;

  res.json({
    status: 'success',
    stats: {
      applications: apps.count,
      enrollments: enrs.count,
      mentors: mentors.count,
      users: users.count
    }
  });
});

router.get('/applications', (req, res) => {
  const db = getDb();
  const applications = db.prepare('SELECT * FROM applications ORDER BY id DESC').all();
  res.json({ status: 'success', applications });
});

router.get('/enrollments', (req, res) => {
  const db = getDb();
  const enrollments = db.prepare('SELECT * FROM enrollments ORDER BY id DESC').all();
  res.json({ status: 'success', enrollments });
});

router.post('/enrollment/review', (req, res) => {
  const { id, status, note } = req.body;
  const db = getDb();
  db.prepare('UPDATE enrollments SET payment_status = ?, admin_note = ?, updated_at = ? WHERE id = ?')
    .run(status, note || '', nowstr(), id);
  
  if (status === 'Verified') {
    const enr = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(id) as any;
    // Check if intern account needs to be created
    const existing = db.prepare('SELECT * FROM intern_accounts WHERE email = ?').get(enr.email);
    if (!existing) {
      db.prepare(`
        INSERT INTO intern_accounts (application_id, name, email, phone, city, college, course, semester, year_of_passing, domain, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(enr.application_id, enr.name, enr.email, enr.phone, enr.city, enr.college, enr.course, enr.semester, enr.year_of_passing, enr.domain, nowstr(), nowstr());
    }
  }
  
  res.json({ status: 'success', message: 'Review updated.' });
});

router.get('/users', (req, res) => {
  const db = getDb();
  const users = db.prepare('SELECT * FROM intern_accounts ORDER BY id DESC').all();
  res.json({ status: 'success', users });
});

router.get('/mentors', (req, res) => {
  const db = getDb();
  const mentors = db.prepare('SELECT * FROM mentors ORDER BY id DESC').all();
  res.json({ status: 'success', mentors });
});

router.post('/add-mentor', (req, res) => {
  const { name, email, domain, password } = req.body;
  const db = getDb();
  try {
    db.prepare('INSERT INTO mentors (name, email, domain, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(name, email, domain, auth.hashPassword(password), nowstr(), nowstr());
    res.json({ status: 'success', message: 'Mentor added.' });
  } catch (error) {
    res.status(400).json({ status: 'error', message: 'Failed to add mentor.' });
  }
});

export default router;
