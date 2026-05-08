/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';

const router = Router();

router.get('/intern/task-queue', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const queue = db.prepare(`
    SELECT iq.*, t.title, t.description, t.task_type, t.estimated_minutes, t.platform_coin_reward
    FROM intern_task_queue iq
    JOIN tasks t ON iq.task_id = t.id
    WHERE iq.intern_id = ? AND iq.status = 'Pending'
    ORDER BY iq.createdat DESC
  `).all(intern.id);

  res.json({ status: 'success', queue });
});

router.post('/intern/task-queue/accept', auth.requireRole('intern'), (req: any, res) => {
  const { queue_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  db.prepare('UPDATE intern_task_queue SET status = "Accepted", updatedat = ? WHERE id = ? AND intern_id = ?')
    .run(nowstr(), queue_id, intern.id);

  res.json({ status: 'success', message: 'Task accepted.' });
});

router.post('/intern/task-queue/skip', auth.requireRole('intern'), (req: any, res) => {
  const { queue_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  db.prepare('UPDATE intern_task_queue SET status = "Skipped", updatedat = ? WHERE id = ? AND intern_id = ?')
    .run(nowstr(), queue_id, intern.id);

  res.json({ status: 'success', message: 'Task skipped.' });
});

export default router;
