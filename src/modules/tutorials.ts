/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import { google } from 'googleapis';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { call_llm } from './ai_copilot.ts';
import { addTransaction } from './economy.ts';

const router = Router();
const youtube = google.youtube('v3');

function parseISO8601Duration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1]) || 0;
  const minutes = parseInt(match[2]) || 0;
  const seconds = parseInt(match[3]) || 0;
  return hours * 3600 + minutes * 60 + seconds;
}

router.get('/intern/tutorials', auth.requireRole('intern'), (req: any, res) => {
  const { task_id, lesson_id } = req.query;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const videos = db.prepare(`
    SELECT tv.*, ts.topic, ts.log_id
    FROM tutorial_videos tv
    JOIN tutorial_suggestions ts ON tv.suggestion_id = ts.id
    WHERE tv.intern_id = ? AND (ts.task_id = ? OR ts.lesson_id = ?)
    AND ts.createdat >= datetime('now', '-24 hours')
  `).all(intern.id, task_id || null, lesson_id || null);

  res.json({ status: 'success', videos });
});

router.post('/intern/tutorials/suggest', auth.requireRole('intern'), async (req: any, res) => {
  const { task_id, lesson_id, topic } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  // 1. Check 24-hour cache
  const cached = db.prepare(`
    SELECT ts.id, ts.log_id
    FROM tutorial_suggestions ts
    WHERE ts.intern_id = ? AND (ts.task_id = ? OR ts.lesson_id = ?) AND ts.topic = ?
    AND ts.createdat >= datetime('now', '-24 hours')
    ORDER BY ts.id DESC LIMIT 1
  `).get(intern.id, task_id || null, lesson_id || null, topic) as any;

  if (cached) {
    const videos = db.prepare('SELECT * FROM tutorial_videos WHERE suggestion_id = ?').all(cached.id);
    return res.json({ status: 'success', suggestion_id: cached.id, log_id: cached.log_id, videos });
  }

  // 2. Build LLM prompt
  let taskTitle = "General Learning";
  let taskDesc = "Learning about " + topic;
  if (task_id) {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task_id) as any;
    taskTitle = task.title;
    taskDesc = task.description;
  }

  // Fetch skill gaps (simplified for now: top 3 lowest level skills)
  const skillGapsList = db.prepare(`
    SELECT s.name FROM intern_skills is
    JOIN skills s ON is.skill_id = s.id
    WHERE is.intern_id = ?
    ORDER BY is.level ASC LIMIT 3
  `).all(intern.id).map((s: any) => s.name).join(', ');

  const prompt = `
    System: You are a learning recommendation assistant for DBERT, an earn-while-you-learn platform.
    You suggest YouTube search queries that help interns find tutorials relevant to their current task.
    Always respond with valid JSON only. No markdown, no preamble.

    User:
    An intern is working on the following:
    - Domain: ${intern.domain}
    - Task Title: ${taskTitle}
    - Task Description: ${taskDesc}
    - Concept they need to understand: ${topic}
    - Current skill gaps (top 3): ${skillGapsList || 'None recorded yet'}

    Suggest ${config.YOUTUBE_MAX_RESULTS} YouTube search queries to help them learn what they need.
    For each query, also write a short 2–3 sentence description explaining what the video will help
    them understand and why it matters for their task.

    Respond ONLY with a JSON array:
    [
      {
        "rank": 1,
        "search_query": "...",
        "description": "..."
      },
      ...
    ]
  `;

  try {
    const llmRes = await call_llm(prompt, { internId: intern.id }, 'tutorial_suggest', db);
    const suggestions = JSON.parse(llmRes.text);

    const suggestionInsert = db.prepare(`
      INSERT INTO tutorial_suggestions (intern_id, task_id, lesson_id, domain, topic, llm_prompt, llm_response, createdat)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(intern.id, task_id || null, lesson_id || null, intern.domain, topic, prompt, llmRes.text, nowstr());
    
    const suggestionId = suggestionInsert.lastInsertRowid;
    const finalVideos: any[] = [];

    // 3. Call YouTube API for each suggestion
    for (const item of suggestions) {
      if (!config.YOUTUBE_API_KEY) break;
      
      const ytRes = await youtube.search.list({
        key: config.YOUTUBE_API_KEY,
        q: item.search_query,
        part: ['snippet'],
        maxResults: 1,
        type: ['video']
      });

      const video = ytRes.data.items?.[0];
      if (video && video.id?.videoId) {
        // Fetch extra metadata (duration)
        const vidMeta = await youtube.videos.list({
          key: config.YOUTUBE_API_KEY,
          id: [video.id.videoId],
          part: ['contentDetails']
        });
        
        const durationStr = vidMeta.data.items?.[0]?.contentDetails?.duration || 'PT0S';
        const durationSec = parseISO8601Duration(durationStr);

        const videoRow = {
          suggestion_id: suggestionId,
          intern_id: intern.id,
          youtube_video_id: video.id.videoId,
          title: video.snippet?.title || 'Video',
          description: item.description,
          channel_name: video.snippet?.channelTitle || 'Channel',
          thumbnail_url: video.snippet?.thumbnails?.high?.url || '',
          duration_seconds: durationSec,
          relevance_rank: item.rank,
          createdat: nowstr()
        };

        const vInsert = db.prepare(`
          INSERT INTO tutorial_videos (suggestion_id, intern_id, youtube_video_id, title, description, channel_name, thumbnail_url, duration_seconds, relevance_rank, createdat)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          videoRow.suggestion_id, 
          videoRow.intern_id, 
          videoRow.youtube_video_id, 
          videoRow.title, 
          videoRow.description, 
          videoRow.channel_name, 
          videoRow.thumbnail_url, 
          videoRow.duration_seconds, 
          videoRow.relevance_rank, 
          videoRow.createdat
        );
        
        finalVideos.push({ ...videoRow, id: vInsert.lastInsertRowid });
      }
    }

    db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "tutorial_suggested", ?, ?)')
      .run(intern.id, suggestionId.toString(), nowstr());

    res.json({ status: 'success', suggestion_id: suggestionId, log_id: llmRes.log_id, videos: finalVideos });
  } catch (error) {
    console.error('Tutorial Suggest Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to generate suggestions.' });
  }
});

router.post('/intern/tutorial/ad-complete', auth.requireRole('intern'), (req: any, res) => {
  const { video_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const video = db.prepare('SELECT * FROM tutorial_videos WHERE id = ? AND intern_id = ?').get(video_id, intern.id) as any;
  if (!video) return res.status(404).json({ status: 'error', message: 'Video not found.' });

  const processAd = () => {
    if (video.ad_completed) return;

    db.prepare('UPDATE tutorial_videos SET ad_completed = 1 WHERE id = ?').run(video_id);

    if (!video.coins_awarded) {
      addTransaction(intern.id, 'PLATFORM', config.TUTORIAL_AD_COIN_REWARD, 'TUTORIAL_AD_REWARD', db, 'tutorial_videos', video_id);
      db.prepare('UPDATE tutorial_videos SET coins_awarded = 1 WHERE id = ?').run(video_id);
    }

    db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "tutorial_ad_completed", ?, ?)')
      .run(intern.id, video_id.toString(), nowstr());
  };

  try {
    db.transaction(processAd)();
    res.json({ 
      status: 'success', 
      coins_earned: video.ad_completed ? 0 : config.TUTORIAL_AD_COIN_REWARD, 
      youtube_video_id: video.youtube_video_id 
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to record ad completion.' });
  }
});

router.post('/intern/tutorial/rate', auth.requireRole('intern'), (req: any, res) => {
  const { suggestion_id, rating, feedback } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const suggestion = db.prepare('SELECT * FROM tutorial_suggestions WHERE id = ? AND intern_id = ?').get(suggestion_id, intern.id) as any;
  if (!suggestion) return res.status(404).json({ status: 'error', message: 'Suggestion not found.' });

  db.prepare('UPDATE tutorial_suggestions SET quality_rating = ?, quality_feedback = ? WHERE id = ?')
    .run(rating, feedback || '', suggestion_id);

  if (suggestion.log_id) {
    db.prepare('UPDATE ai_usage_log SET quality_rating = ?, quality_feedback = ?, rated_at = ? WHERE id = ?')
      .run(rating, feedback || '', nowstr(), suggestion.log_id);
  }

  db.prepare('INSERT INTO learning_events (intern_id, event_type, event_value, createdat) VALUES (?, "tutorial_rated", ?, ?)')
    .run(intern.id, suggestion_id.toString(), nowstr());

  res.json({ status: 'success' });
});

export default router;
