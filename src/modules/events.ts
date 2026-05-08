/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import { getDb, nowstr } from '../db.ts';
import * as auth from '../auth.ts';

const router = Router();

router.get('/events', (req, res) => {
  const db = getDb();
  const events = db.prepare('SELECT * FROM platform_events WHERE is_active = 1 AND event_date >= date("now") ORDER BY event_date ASC').all();
  res.json({ status: 'success', events });
});

router.post('/events/register', auth.requireRole('intern'), (req: any, res) => {
  const { event_id } = req.body;
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  try {
    db.prepare('INSERT INTO event_registrations (event_id, intern_id, registeredat) VALUES (?, ?, ?)')
      .run(event_id, intern.id, nowstr());
    res.json({ status: 'success', message: 'Registered for event.' });
  } catch (e) {
    res.status(400).json({ status: 'error', message: 'Already registered or invalid event.' });
  }
});

export default router;
