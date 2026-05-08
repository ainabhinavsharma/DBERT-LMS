/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import { getDb, nowstr } from '../db.ts';
import * as auth from '../auth.ts';

const router = Router();

// In Phase 4, companies have a simplified portal for posting job requirements
// and viewing top-tier portfolios.

router.get('/company/top-interns', (req, res) => {
  const db = getDb();
  
  // Top 10 interns based on average skill levels and task completions
  const topInterns = db.prepare(`
    SELECT i.id, i.name, i.domain, p.slug, p.headline,
           AVG(isk.level) as avg_skill
    FROM intern_accounts i
    JOIN intern_portfolio p ON i.id = p.intern_id
    JOIN intern_skills isk ON i.id = isk.intern_id
    GROUP BY i.id
    HAVING avg_skill > 60
    ORDER BY avg_skill DESC
    LIMIT 10
  `).all();

  res.json({ status: 'success', interns: topInterns });
});

router.post('/company/post-jd', (req: any, res) => {
  const { company_name, title, description, domain, location } = req.body;
  const db = getDb();

  db.prepare(`
    INSERT INTO job_postings (company_name, title, description, domain, location, createdat, is_active)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(company_name, title, description, domain, location, nowstr());

  res.json({ status: 'success', message: 'Job posting submitted for review.' });
});

export default router;
