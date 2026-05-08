/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { GoogleGenerativeAI } from '@google/generative-ai';

const router = Router();

/**
 * Core LLM caller with rate limiting, sanitization, and logging.
 */
export async function call_llm(prompt: string, userContext: { internId?: number; mentorId?: number; adminTrigger?: number }, endpointName: string, conn: any) {
  const sanitizedPrompt = auth.sanitizePrompt(prompt);
  
  // Daily rate limit check
  const today = new Date().toISOString().split('T')[0];
  const userId = userContext.internId || userContext.mentorId;
  const limit = userContext.internId ? config.AI_INTERN_DAILY_LIMIT : config.AI_MENTOR_DAILY_LIMIT;
  
  if (userId) {
    const userTypeCol = userContext.internId ? 'intern_id' : 'mentor_id';
    const count = conn.prepare(`SELECT COUNT(*) as count FROM ai_usage_log WHERE ${userTypeCol} = ? AND createdat LIKE ?`)
      .get(userId, `${today}%`).count;

    if (count >= limit) {
      throw new Error('Daily AI limit reached.');
    }
  }

  try {
    // Current environment uses Gemini
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const result = await model.generateContent(sanitizedPrompt);
    const text = result.response.text();

    const info = conn.prepare(`
      INSERT INTO ai_usage_log (intern_id, mentor_id, admin_trigger, endpoint, provider, model, prompt_text, response_text, createdat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userContext.internId || null, 
      userContext.mentorId || null, 
      userContext.adminTrigger || 0,
      endpointName, 
      'google_gemini_free', 
      'gemini-1.5-flash', 
      sanitizedPrompt, 
      text, 
      nowstr()
    );

    return { text, log_id: info.lastInsertRowid };
  } catch (error) {
    console.error('LLM Error:', error);
    throw error;
  }
}

// ── Intern Endpoints ────────────────────────────────────────────────────────

router.post('/intern/task-explain', auth.requireRole('intern'), async (req: any, res) => {
  const { task_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task_id) as any;
  if (!task) return res.status(404).json({ status: 'error', message: 'Task not found' });

  const prompt = `Topic: ${task.title}\nDescription: ${task.description}\n\nExplain this task in simple steps for a beginner. Highlight what skills are needed.`;
  
  try {
    const aiRes = await call_llm(prompt, { internId: intern.id }, 'task-explain', db);
    res.json({ status: 'success', ...aiRes });
  } catch (e: any) {
    res.status(429).json({ status: 'error', message: e.message });
  }
});

router.post('/intern/task-hint', auth.requireRole('intern'), async (req: any, res) => {
  const { task_id, stuck_note } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task_id) as any;
  const prompt = `Task: ${task.title}\nDescription: ${task.description}\nIntern says: ${stuck_note || 'I am stuck.'}\n\nProvide 2 helpful hints without giving away the direct solution.`;

  try {
    const aiRes = await call_llm(prompt, { internId: intern.id }, 'task-hint', db);
    res.json({ status: 'success', ...aiRes });
  } catch (e: any) {
    res.status(429).json({ status: 'error', message: e.message });
  }
});

router.post('/intern/reflection-summarize', auth.requireRole('intern'), async (req: any, res) => {
  const { reflection_text } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const prompt = `Intern reflection: ${reflection_text}\n\nPolish this reflection into a professional summary that highlights learning outcomes and skills used.`;

  try {
    const aiRes = await call_llm(prompt, { internId: intern.id }, 'reflection-summarize', db);
    res.json({ status: 'success', ...aiRes });
  } catch (e: any) {
    res.status(429).json({ status: 'error', message: e.message });
  }
});

router.post('/intern/plan/weekly', auth.requireRole('intern'), async (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  // Weekly plan caching (simplified: check if a 'plan/weekly' log exists for this week)
  const lastPlan = db.prepare(`
    SELECT * FROM ai_usage_log 
    WHERE intern_id = ? AND endpoint = 'plan/weekly' 
    AND createdat >= date('now', '-7 days')
    ORDER BY id DESC LIMIT 1
  `).get(intern.id) as any;

  if (lastPlan) {
    return res.json({ status: 'success', text: lastPlan.response_text, log_id: lastPlan.id });
  }

  const prompt = `Create a 7-day personalized study plan for an intern in ${intern.domain} branch. Focus on foundational skills.`;

  try {
    const aiRes = await call_llm(prompt, { internId: intern.id }, 'plan/weekly', db);
    res.json({ status: 'success', ...aiRes });
  } catch (e: any) {
    res.status(429).json({ status: 'error', message: e.message });
  }
});

// ── Quality Rating ──────────────────────────────────────────────────────────

router.post('/ai/rate', (req: any, res) => {
  const { log_id, rating, feedback } = req.body;
  if (!log_id || !rating || rating < 1 || rating > 5) {
    return res.status(400).json({ status: 'error', message: 'Invalid rating' });
  }

  const user = auth.getCurrentUser(req);
  if (!user) return res.status(401).json({ status: 'error', message: 'Unauthorized' });

  const db = getDb();
  const log = db.prepare('SELECT * FROM ai_usage_log WHERE id = ?').get(log_id) as any;
  if (!log) return res.status(404).json({ status: 'error', message: 'Log not found' });

  // Ownership check
  if (user.role === 'intern' && log.intern_id !== auth.getInternFromSession(req).id) {
    return res.status(403).json({ status: 'error', message: 'Forbidden' });
  }

  db.prepare('UPDATE ai_usage_log SET quality_rating = ?, quality_feedback = ?, rated_at = ? WHERE id = ?')
    .run(rating, feedback || '', nowstr(), log_id);

  db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "ai_response_rated", ?, ?)')
    .run(log.intern_id, log_id.toString(), nowstr());

  res.json({ status: 'success' });
});

router.post('/intern/analyze-skills', auth.requireRole('intern'), async (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  // Get current skills
  const skills = db.prepare(`
    SELECT s.name, is.level 
    FROM intern_skills is 
    JOIN skills s ON is.skill_id = s.id 
    WHERE is.intern_id = ?
  `).all(intern.id) as any[];

  // Get completed tasks
  const tasks = db.prepare(`
    SELECT t.title 
    FROM task_submissions ts 
    JOIN tasks t ON ts.task_id = t.id 
    WHERE ts.intern_id = ? AND ts.status = 'Graded'
  `).all(intern.id) as any[];

  const skillStr = skills.map(s => `${s.name} (Level ${s.level})`).join(', ');
  const taskStr = tasks.map(t => t.title).join(', ');

  const prompt = `Current Skills: ${skillStr}\nCompleted Tasks: ${taskStr}\nDomain: ${intern.domain}\n\nPerform a professional skill gap analysis. What are the top 2 things I should focus on next to be job-ready? Give a encouraging summary.`;

  try {
    const aiRes = await call_llm(prompt, { internId: intern.id }, 'analyze-skills', db);
    res.json({ status: 'success', ...aiRes });
  } catch (e: any) {
    res.status(429).json({ status: 'error', message: e.message });
  }
});

export default router;
