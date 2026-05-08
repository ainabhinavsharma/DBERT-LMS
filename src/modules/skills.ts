/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';

const router = Router();

router.get('/intern/skills', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const skills = db.prepare(`
    SELECT s.*, is.level, is.evidence_count
    FROM skills s
    LEFT JOIN intern_skills is ON s.id = is.skill_id AND is.intern_id = ?
    WHERE s.is_active = 1
  `).all(intern.id);

  res.json({ status: 'success', skills });
});

/**
 * Internal helper to update skill levels based on task performance.
 * Called during task grading (Phase 2).
 */
export function updateInternSkills(internId: number, taskId: number, conn: any) {
  const taskSkills = conn.prepare('SELECT skill_id, weight FROM task_skills WHERE task_id = ?').all(taskId);
  
  for (const ts of taskSkills) {
    const existing = conn.prepare('SELECT * FROM intern_skills WHERE intern_id = ? AND skill_id = ?').get(internId, ts.skill_id);
    
    if (existing) {
      // Logic: increase level by (10 * weight), capped at 100
      const newLevel = Math.min(existing.level + Math.round(10 * ts.weight), 100);
      conn.prepare('UPDATE intern_skills SET level = ?, evidence_count = evidence_count + 1, last_updated = ? WHERE id = ?')
        .run(newLevel, nowstr(), existing.id);
    } else {
      conn.prepare('INSERT INTO intern_skills (intern_id, skill_id, level, evidence_count, last_updated) VALUES (?, ?, ?, 1, ?)')
        .run(internId, ts.skill_id, Math.round(10 * ts.weight), nowstr());
    }
  }
}

export default router;
