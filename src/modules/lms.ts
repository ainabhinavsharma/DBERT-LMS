/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { addTransaction, getOrCreateWallet } from './economy.ts';

const router = Router();

// Helper to compute engagement level (simplified for now)
function getEngagementLevel(internId: number, conn: any) {
  const account = conn.prepare('SELECT created_at FROM intern_accounts WHERE id = ?').get(internId);
  const created = new Date(account.created_at);
  const now = new Date();
  const diffDays = (now.getTime() - created.getTime()) / (1000 * 3600 * 24);

  if (diffDays < 7) return 'Not enough data';
  
  const attendance = conn.prepare('SELECT COUNT(*) as count FROM attendance WHERE intern_id = ? AND status = "Present"').get(internId);
  if (attendance.count > 20) return 'High';
  if (attendance.count > 10) return 'Medium';
  return 'Low';
}

router.get('/intern/dashboard-data', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const wallet = getOrCreateWallet(intern.id, db);
  const engagement = getEngagementLevel(intern.id, db);

  // Today's stats
  const today = new Date().toISOString().split('T')[0];
  const presence = db.prepare('SELECT * FROM attendance WHERE intern_id = ? AND date = ?').get(intern.id, today) as any;

  res.json({
    status: 'success',
    data: {
      intern_name: intern.name,
      domain: intern.domain,
      wallet: {
        platform_balance: wallet.platform_balance,
        cash_balance: wallet.cash_balance
      },
      analytics: {
        engagement_level: engagement,
        today_engagement_seconds: presence?.engagement_seconds || 0,
        today_status: presence?.status || 'Absent'
      },
      batch: {
        label: config.BATCH_LABEL,
        start_date: config.BATCH_START_DATE
      }
    }
  });
});

router.get('/intern/courses', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();
  // Filter by domain or show all? Spec implies domain specific filtering usually.
  const courses = db.prepare('SELECT * FROM courses WHERE domain = ? AND is_active = 1').all(intern.domain);
  res.json({ status: 'success', courses });
});

router.get('/intern/course/:slug', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();
  const course = db.prepare('SELECT * FROM courses WHERE slug = ?').get(req.params.slug) as any;
  if (!course) return res.status(404).json({ status: 'error', message: 'Course not found' });

  const modules = db.prepare('SELECT * FROM modules WHERE course_id = ? ORDER BY orderindex').all(course.id) as any[];
  
  const courseData = modules.map(mod => {
    const lessons = db.prepare(`
      SELECT l.*, lp.is_completed 
      FROM lessons l
      LEFT JOIN lesson_progress lp ON l.id = lp.lesson_id AND lp.intern_id = ?
      WHERE l.module_id = ?
      ORDER BY l.orderindex
    `).all(intern.id, mod.id);
    
    const tasks = db.prepare('SELECT * FROM tasks WHERE module_id = ? AND is_active = 1').all(mod.id);
    
    return { ...mod, lessons, tasks };
  });

  res.json({ status: 'success', course, modules: courseData });
});

router.post('/intern/lesson-complete', auth.requireRole('intern'), (req: any, res) => {
  const { lesson_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lesson_id) as any;
  if (!lesson) return res.status(404).json({ status: 'error', message: 'Lesson not found' });

  const existing = db.prepare('SELECT * FROM lesson_progress WHERE lesson_id = ? AND intern_id = ?').get(lesson_id, intern.id) as any;
  
  if (existing && existing.is_completed) {
    return res.json({ status: 'success', message: 'Lesson already completed.', already_completed: true });
  }

  const completeLesson = () => {
    db.prepare('INSERT OR REPLACE INTO lesson_progress (lesson_id, intern_id, is_completed, completedat) VALUES (?, ?, 1, ?)')
      .run(lesson_id, intern.id, nowstr());

    if (lesson.platform_coin_reward > 0) {
      addTransaction(intern.id, 'PLATFORM', lesson.platform_coin_reward, 'TASK_REWARD', db, 'lessons', lesson_id);
    }

    db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "lesson_complete", ?, ?)')
      .run(intern.id, lesson_id.toString(), nowstr());
  };

  try {
    db.transaction(completeLesson)();
    res.json({ status: 'success', message: 'Lesson completed!', coins_earned: lesson.platform_coin_reward });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to complete lesson.' });
  }
});

router.post('/intern/ping', auth.requireRole('intern'), (req: any, res) => {
  const { seconds } = req.body; // client reports seconds? Spec says cap it.
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const token = auth.getSessionTokenFromRequest(req);
  const session = db.prepare('SELECT * FROM user_sessions WHERE session_token = ?').get(token) as any;

  const now = new Date();
  const lastPing = session.last_ping ? new Date(session.last_ping) : null;
  
  // Safeguards
  if (lastPing && (now.getTime() - lastPing.getTime()) < config.PING_MIN_INTERVAL_SECONDS * 1000) {
    return res.json({ status: 'success', message: 'Ping too frequent' });
  }

  const delta = Math.min(seconds || 30, config.PING_MAX_DELTA_SECONDS);
  const totalEngagement = Math.min((session.engagement_seconds || 0) + delta, config.ATTENDANCE_MAX_SECONDS_PER_DAY);

  db.prepare('UPDATE user_sessions SET engagement_seconds = ?, last_ping = ? WHERE id = ?')
    .run(totalEngagement, now.toISOString(), session.id);

  // Update attendance table for today
  const today = now.toISOString().split('T')[0];
  const existingAttendance = db.prepare('SELECT * FROM attendance WHERE intern_id = ? AND date = ?').get(intern.id, today) as any;

  let finalEngagement = delta;
  if (existingAttendance) {
    finalEngagement = Math.min(existingAttendance.engagement_seconds + delta, config.ATTENDANCE_MAX_SECONDS_PER_DAY);
  }

  let status = 'Absent';
  if (finalEngagement >= config.ATTENDANCE_PRESENT_SECONDS) status = 'Present';
  else if (finalEngagement >= config.ATTENDANCE_PARTIAL_SECONDS) status = 'Partial';

  db.prepare(`
    INSERT INTO attendance (intern_id, date, status, engagement_seconds)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(intern_id, date) DO UPDATE SET
      status = excluded.status,
      engagement_seconds = excluded.engagement_seconds
  `).run(intern.id, today, status, finalEngagement);

  res.json({ status: 'success', status_label: status });
});

export default router;
