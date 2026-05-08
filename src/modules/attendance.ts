/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb } from '../db.ts';

const router = Router();

/**
 * LMS intent score ( engagement based )
 * 0-33 -> Low, 34-66 -> Medium, 67-100 -> High
 */
export function computeIntentScore(internId: number, conn: any): number | null {
  const account = conn.prepare('SELECT created_at FROM intern_accounts WHERE id = ?').get(internId);
  const created = new Date(account.created_at);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - created.getTime()) / (1000 * 3600 * 24));
  
  if (diffDays < 7) return null; // "Not enough data"

  let score = 0;

  // Present days (30%)
  const presentDays = conn.prepare('SELECT COUNT(*) as count FROM attendance WHERE intern_id = ? AND status = "Present" AND date >= date("now", "-30 days")').get(internId);
  score += Math.min((presentDays.count / 20) * 30, 30); // 20 days = 100% of this weight

  // Lessons completed (20%)
  const lessons = conn.prepare('SELECT COUNT(*) as count FROM lesson_progress WHERE intern_id = ? AND is_completed = 1').get(internId);
  score += Math.min((lessons.count / 10) * 20, 20); // 10 lessons = 100% of this weight

  // Tasks submitted (15%)
  const tasks = conn.prepare('SELECT COUNT(*) as count FROM task_submissions WHERE intern_id = ?').get(internId);
  score += Math.min((tasks.count / 5) * 15, 15);

  return Math.round(score);
}

export function getIntentLabel(score: number | null): string {
  if (score === null) return "Not enough data";
  if (score <= 33) return "Low";
  if (score <= 66) return "Medium";
  return "High";
}

router.get('/intern/attendance', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const logs = db.prepare('SELECT date, status FROM attendance WHERE intern_id = ? ORDER BY date DESC LIMIT 30').all(intern.id);
  const score = computeIntentScore(intern.id, db);
  const label = getIntentLabel(score);

  res.json({
    status: 'success',
    attendance: logs,
    intent: {
      score: null, // Intern sees label only per spec
      label: label
    }
  });
});

// Admin view
router.get('/admin/analytics/engagement-summary', (req: any, res) => {
  if (!auth.isAdminRequest(req)) return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  
  const db = getDb();
  const interns = db.prepare('SELECT id, name FROM intern_accounts').all() as any[];
  
  const summary = interns.map(i => {
    const score = computeIntentScore(i.id, db);
    return {
      id: i.id,
      name: i.name,
      score: score,
      label: getIntentLabel(score)
    };
  });

  res.json({ status: 'success', summary });
});

export default router;
