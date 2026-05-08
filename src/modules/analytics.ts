/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb } from '../db.ts';

const router = Router();

router.get('/admin/analytics/engagement-summary', auth.requireRole('admin'), (req: any, res) => {
  const db = getDb();
  
  // Aggregated engagement across all interns
  const stats = db.prepare(`
    SELECT 
      COUNT(DISTINCT intern_id) as active_interns,
      AVG(level) as avg_skill_level
    FROM intern_skills
  `).get() as any;

  const intentGroups = db.prepare(`
    SELECT 
      (CASE 
        WHEN coins_awarded > 1000 THEN 'High'
        WHEN coins_awarded > 500 THEN 'Medium'
        ELSE 'Low'
      END) as intent_label,
      COUNT(*) as count
    FROM intern_wallet
    GROUP BY intent_label
  `).all();

  res.json({ status: 'success', summary: { stats, intentGroups } });
});

router.get('/admin/analytics/ai-usage', auth.requireRole('admin'), (req: any, res) => {
  const db = getDb();
  
  const usage = db.prepare(`
    SELECT endpoint, provider, COUNT(*) as count, AVG(quality_rating) as avg_rating
    FROM ai_usage_log
    GROUP BY endpoint, provider
  `).all();

  res.json({ status: 'success', usage });
});

router.get('/admin/analytics/export-training-data', auth.requireRole('admin'), (req: any, res) => {
  const db = getDb();
  
  // Export logs with high rating for RLHF or fine-tuning
  const logs = db.prepare(`
    SELECT prompt_text, response_text, quality_rating, quality_feedback
    FROM ai_usage_log
    WHERE quality_rating >= 4
  `).all();

  res.json({ status: 'success', count: logs.length, data: logs });
});

router.get('/admin/analytics/economy-summary', auth.requireRole('admin'), (req: any, res) => {
  const db = getDb();
  
  const economy = db.prepare(`
    SELECT 
      SUM(platform_balance) as total_platform_held,
      SUM(cash_balance) as total_cash_held,
      (SELECT SUM(amount) FROM withdrawal_requests WHERE status = 'Completed') as total_withdrawn
    FROM wallets
  `).get() as any;

  res.json({ status: 'success', economy });
});

router.get('/admin/analytics/funnel', auth.requireRole('admin'), (req: any, res) => {
  const db = getDb();
  
  const counts = {
    total_applications: (db.prepare('SELECT COUNT(*) as count FROM applications').get() as any).count,
    enrollments_pending: (db.prepare('SELECT COUNT(*) as count FROM enrollments WHERE payment_status = "Pending Verification"').get() as any).count,
    active_interns: (db.prepare('SELECT COUNT(*) as count FROM intern_accounts WHERE is_active = 1').get() as any).count
  };

  res.json({ status: 'success', funnel: counts });
});

export default router;
