/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import { getDb, nowstr } from '../db.ts';
import * as auth from '../auth.ts';
import * as config from '../config.ts';
import { addTransaction } from './economy.ts';

const router = Router();

router.get('/intern/referrals', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  const db = getDb();

  const referrals = db.prepare(`
    SELECT i.name, r.status, r.createdat
    FROM referrals r
    JOIN intern_accounts i ON r.referee_id = i.id
    WHERE r.referrer_id = ?
  `).all(intern.id);

  res.json({ 
    status: 'success', 
    referrals,
    referral_code: Buffer.from(intern.email).toString('base64').substring(0, 8)
  });
});

// Admin tool to payout referrals
export function processReferralPalyout(referrerId: number, refereeId: number, conn: any) {
  addTransaction(referrerId, 'PLATFORM', config.REFERRAL_CASH_COINS, 'REFERRAL_REWARD', conn, 'referrals', refereeId);
}

export default router;
