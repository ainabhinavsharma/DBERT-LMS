/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { computeIntentScore, getIntentLabel } from './attendance.ts';

const router = Router();

router.get('/mentor/dashboard-data', auth.requireRole('mentor'), (req: any, res) => {
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();

  // Basic stats
  const mentees = db.prepare('SELECT id FROM intern_accounts WHERE domain = ?').all(mentor.domain);
  const pendingTasks = db.prepare(`
    SELECT COUNT(*) as count 
    FROM task_submissions ts
    JOIN intern_accounts i ON ts.intern_id = i.id
    WHERE i.domain = ? AND ts.status = 'Submitted'
  `).get(mentor.domain) as any;

  res.json({
    status: 'success',
    data: {
      mentor_name: mentor.name,
      domain: mentor.domain,
      stats: {
        total_mentees: mentees.length,
        pending_tasks: pendingTasks.count
      }
    }
  });
});

router.get('/mentor/mentees-analytics', auth.requireRole('mentor'), (req: any, res) => {
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();

  const mentees = db.prepare('SELECT id, name, email, created_at FROM intern_accounts WHERE domain = ?').all(mentor.domain) as any[];

  const analytics = mentees.map(m => {
    const score = computeIntentScore(m.id, db);
    const tasks = db.prepare('SELECT COUNT(*) as count FROM task_submissions WHERE intern_id = ? AND status = "Graded"').get(m.id) as any;
    
    return {
      id: m.id,
      name: m.name,
      email: m.email,
      intent_score: score,
      intent_label: getIntentLabel(score),
      tasks_completed: tasks.count,
      joined_at: m.created_at
    };
  });

  res.json({ status: 'success', mentees: analytics });
});

router.post('/mentor/notes', auth.requireRole('mentor'), (req: any, res) => {
  const { intern_id, note } = req.body;
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();

  db.prepare('INSERT INTO mentor_intern_notes (mentor_id, intern_id, note, createdat) VALUES (?, ?, ?, ?)')
    .run(mentor.id, intern_id, note, nowstr());

  res.json({ status: 'success', message: 'Note saved.' });
});

router.get('/mentor/notes/:intern_id', auth.requireRole('mentor'), (req: any, res) => {
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();

  const notes = db.prepare('SELECT * FROM mentor_intern_notes WHERE mentor_id = ? AND intern_id = ? ORDER BY id DESC')
    .all(mentor.id, req.params.intern_id);

  res.json({ status: 'success', notes });
});

router.get('/mentor/mentee-details/:id', auth.requireRole('mentor'), (req: any, res) => {
  const mentor = auth.getMentorFromSession(req);
  const db = getDb();
  const internId = req.params.id;

  // Verify domain ownership
  const intern = db.prepare('SELECT * FROM intern_accounts WHERE id = ? AND domain = ?').get(internId, mentor.domain) as any;
  if (!intern) return res.status(403).json({ status: 'error', message: 'Unauthorized' });

  // 1. Task History
  const submissions = db.prepare(`
    SELECT ts.*, t.title as task_title 
    FROM task_submissions ts 
    JOIN tasks t ON ts.task_id = t.id 
    WHERE ts.intern_id = ?
  `).all(internId);

  // 2. Skill Progress
  const skills = db.prepare(`
    SELECT s.name, is.level 
    FROM intern_skills is 
    JOIN skills s ON is.skill_id = s.id 
    WHERE is.intern_id = ?
  `).all(internId);

  // 3. AI Copilot Usage
  const aiStats = db.prepare(`
    SELECT endpoint, COUNT(*) as count 
    FROM ai_usage_log 
    WHERE intern_id = ? 
    GROUP BY endpoint
  `).all(internId);

  // 4. Attendance Pattern (Last 14 days)
  const attendance = db.prepare(`
    SELECT date, status 
    FROM attendance 
    WHERE intern_id = ? 
    ORDER BY date DESC LIMIT 14
  `).all(internId);

  res.json({
    status: 'success',
    intern: {
      name: intern.name,
      email: intern.email,
      course_id: intern.primary_course_id
    },
    submissions,
    skills,
    aiStats,
    attendance
  });
});

export default router;
