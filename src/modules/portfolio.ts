/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';

const router = Router();

router.get('/portfolio/:slug', (req, res) => {
  const { slug } = req.params;
  const db = getDb();
  const portfolio = db.prepare('SELECT * FROM intern_portfolio WHERE slug = ?').get(slug) as any;
  if (!portfolio) return res.status(404).send('Portfolio not found');

  const intern = db.prepare('SELECT * FROM intern_accounts WHERE id = ?').get(portfolio.intern_id) as any;
  const submissions = db.prepare(`
    SELECT ts.*, t.title, t.description
    FROM task_submissions ts
    JOIN tasks t ON ts.task_id = t.id
    WHERE ts.intern_id = ? AND ts.is_showcase = 1
  `).all(intern.id);

  const skills = db.prepare(`
    SELECT s.name, is.level
    FROM intern_skills is
    JOIN skills s ON is.skill_id = s.id
    WHERE is.intern_id = ? AND is.level > 20
    ORDER BY is.level DESC
  `).all(intern.id);

  res.render('portfolio.html', { intern, portfolio, submissions, skills });
});

router.post('/intern/portfolio/update', auth.requireRole('intern'), (req: any, res) => {
  const { headline, summary } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  db.prepare(`
    INSERT INTO intern_portfolio (intern_id, slug, headline, summary, last_updated)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(intern_id) DO UPDATE SET
      headline = excluded.headline,
      summary = excluded.summary,
      last_updated = excluded.last_updated
  `).run(intern.id, intern.email.split('@')[0], headline, summary, nowstr());

  res.json({ status: 'success', message: 'Portfolio updated.' });
});

export default router;
