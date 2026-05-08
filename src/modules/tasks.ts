/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import { addTransaction } from './economy.ts';

const router = Router();

router.get('/intern/tasks', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();
  
  // Tasks from modules the intern is enrolled in (via domain check usually)
  const tasks = db.prepare(`
    SELECT t.*, ts.status as submission_status, ts.score, ts.feedback
    FROM tasks t
    JOIN modules m ON t.module_id = m.id
    JOIN courses c ON m.course_id = c.id
    LEFT JOIN task_submissions ts ON t.id = ts.task_id AND ts.intern_id = ?
    WHERE c.domain = ? AND t.is_active = 1
  `).all(intern.id, intern.domain);

  res.json({ status: 'success', tasks });
});

router.post('/intern/task-submit', auth.requireRole('intern'), (req: any, res) => {
  const { task_id, submission_text, submission_link } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task_id) as any;
  if (!task) return res.status(404).json({ status: 'error', message: 'Task not found' });

  try {
    db.prepare(`
      INSERT INTO task_submissions (task_id, intern_id, submission_text, submission_link, status, createdat, updatedat)
      VALUES (?, ?, ?, ?, 'Submitted', ?, ?)
      ON CONFLICT(task_id, intern_id) DO UPDATE SET
        submission_text = excluded.submission_text,
        submission_link = excluded.submission_link,
        status = 'Submitted',
        updatedat = excluded.updatedat
    `).run(task_id, intern.id, submission_text, submission_link, nowstr(), nowstr());

    db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "task_submit", ?, ?)')
      .run(intern.id, task_id.toString(), nowstr());

    res.json({ status: 'success', message: 'Task submitted successfully.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to submit task.' });
  }
});

// Mentor grading routes
router.get('/mentor/tasks', auth.requireRole('mentor'), (req: any, res) => {
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();
  
  const submissions = db.prepare(`
    SELECT ts.*, t.title as task_title, i.name as intern_name, i.email as intern_email
    FROM task_submissions ts
    JOIN tasks t ON ts.task_id = t.id
    JOIN intern_accounts i ON ts.intern_id = i.id
    WHERE i.domain = ? AND ts.status = 'Submitted'
  `).all(mentor.domain);

  res.json({ status: 'success', submissions });
});

router.post('/mentor/task-grade', auth.requireRole('mentor'), (req: any, res) => {
  const { submission_id, score, feedback } = req.body;
  const db = getDb();

  const submission = db.prepare('SELECT * FROM task_submissions WHERE id = ?').get(submission_id) as any;
  if (!submission) return res.status(404).json({ status: 'error', message: 'Submission not found' });

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(submission.task_id) as any;

  const processGrade = () => {
    db.prepare('UPDATE task_submissions SET status = "Graded", score = ?, feedback = ?, updatedat = ? WHERE id = ?')
      .run(score, feedback || '', nowstr(), submission_id);

    // Grant coins based on score percentage? Spec says platform_coin_reward and cash_coin_reward for tasks.
    // Let's grant full if score > 50% for now.
    if (score >= (task.max_points / 2)) {
      if (task.platform_coin_reward > 0) {
        addTransaction(submission.intern_id, 'PLATFORM', task.platform_coin_reward, 'TASK_REWARD', db, 'tasks', task.id);
      }
      if (task.cash_coin_reward > 0) {
        addTransaction(submission.intern_id, 'CASH', task.cash_coin_reward, 'TASK_REWARD', db, 'tasks', task.id);
      }
    }

    db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "task_grade", ?, ?)')
      .run(submission.intern_id, task.id.toString(), nowstr());
  };

  try {
    db.transaction(processGrade)();
    res.json({ status: 'success', message: 'Grade submitted.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to grade submission.' });
  }
});

export default router;
