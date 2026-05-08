/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Router } from 'express';
import * as auth from '../auth.ts';
import { getDb, nowstr } from '../db.ts';
import * as config from '../config.ts';
import { gateway } from '../payment_gateway.ts';

const router = Router();

export const VALID_REASONS = new Set([
  'TASK_REWARD', 'AD_REWARD', 'REFERRAL', 'PROJECT_PAYOUT',
  'MENTOR_SESSION', 'WITHDRAWAL', 'ENROLLMENT_FEE',
  'ATTENDANCE_BONUS', 'TUTORIAL_AD_REWARD', 'PLATFORM_FEE'
]);

/**
 * Ensures wallet row exists and returns it.
 */
export function getOrCreateWallet(internId: number, conn: any): any {
  let wallet = conn.prepare('SELECT * FROM wallets WHERE intern_id = ?').get(internId);
  if (!wallet) {
    conn.prepare('INSERT INTO wallets (intern_id, platform_balance, cash_balance, platform_earned_lifetime, cash_earned_lifetime, createdat, updatedat) VALUES (?, 0, 0, 0, 0, ?, ?)')
      .run(internId, nowstr(), nowstr());
    wallet = conn.prepare('SELECT * FROM wallets WHERE intern_id = ?').get(internId);
  }
  return wallet;
}

/**
 * Adds transaction and updates wallet balance atomically.
 */
export function addTransaction(internId: number, currencyType: 'PLATFORM' | 'CASH', amount: number, reason: string, conn: any, referenceTable?: string, referenceId?: number) {
  if (!['PLATFORM', 'CASH'].includes(currencyType)) throw new Error('Invalid currency type');
  if (amount === 0) return; // Allow zero? Spec says amount > 0 for non-withdrawals, but let's be strict
  if (!VALID_REASONS.has(reason)) throw new Error(`Invalid transaction reason: ${reason}`);

  const updateWallet = () => {
    const wallet = getOrCreateWallet(internId, conn);
    
    if (currencyType === 'PLATFORM') {
      const newBal = wallet.platform_balance + amount;
      const newLifetime = amount > 0 ? wallet.platform_earned_lifetime + amount : wallet.platform_earned_lifetime;
      conn.prepare('UPDATE wallets SET platform_balance = ?, platform_earned_lifetime = ?, updatedat = ? WHERE intern_id = ?')
        .run(newBal, newLifetime, nowstr(), internId);
    } else {
      const newBal = wallet.cash_balance + amount;
      const newLifetime = amount > 0 ? wallet.cash_earned_lifetime + amount : wallet.cash_earned_lifetime;
      
      if (newBal < 0) throw new Error('Insufficient cash balance');
      
      conn.prepare('UPDATE wallets SET cash_balance = ?, cash_earned_lifetime = ?, updatedat = ? WHERE intern_id = ?')
        .run(newBal, newLifetime, nowstr(), internId);
    }

    conn.prepare('INSERT INTO transactions (intern_id, currency_type, amount, reason, reference_table, reference_id, createdat) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(internId, currencyType, amount, reason, referenceTable || null, referenceId || null, nowstr());
  };

  conn.transaction(updateWallet)();
}

// ── Intern Endpoints ────────────────────────────────────────────────────────

router.get('/intern/wallet', auth.requireRole('intern'), (req: any, res) => {
  const intern = auth.getInternFromSession(req);
  if (!intern) return res.status(401).json({ status: 'error', message: 'Unauthorized' });

  const db = getDb();
  const wallet = getOrCreateWallet(intern.id, db);
  const transactions = db.prepare('SELECT * FROM transactions WHERE intern_id = ? ORDER BY id DESC LIMIT 50').all(intern.id);

  res.json({
    status: 'success',
    wallet: {
      platform_balance: wallet.platform_balance,
      cash_balance: wallet.cash_balance,
      platform_earned_lifetime: wallet.platform_earned_lifetime,
      cash_earned_lifetime: wallet.cash_earned_lifetime
    },
    transactions,
    config: {
      min_withdrawal_cash: config.MIN_WITHDRAWAL_CASH
    }
  });
});

router.post('/intern/withdraw', auth.requireRole('intern'), (req: any, res) => {
  const { amount, destination, destination_type } = req.body;
  const intern = auth.getInternFromSession(req);

  if (!amount || amount < config.MIN_WITHDRAWAL_CASH) {
    return res.status(400).json({ status: 'error', message: `Minimum withdrawal is ${config.MIN_WITHDRAWAL_CASH} Cash Coins.` });
  }

  const db = getDb();
  const wallet = getOrCreateWallet(intern.id, db);

  if (wallet.cash_balance < amount) {
    return res.status(400).json({ status: 'error', message: 'Insufficient balance.' });
  }

  // Check for pending requests
  const pending = db.prepare('SELECT id FROM withdrawal_requests WHERE intern_id = ? AND status = "Pending"').get(intern.id);
  if (pending) {
    return res.status(400).json({ status: 'error', message: 'You already have a pending withdrawal request.' });
  }

  try {
    db.prepare('INSERT INTO withdrawal_requests (intern_id, amount, destination, destination_type, status, createdat, updatedat) VALUES (?, ?, ?, ?, "Pending", ?, ?)')
      .run(intern.id, amount, destination, destination_type || 'upi', nowstr(), nowstr());
    
    // We don't deduct until admin approval to avoid "locked" funds confusion, 
    // but the spec suggests deduction on approval.
    
    res.json({ status: 'success', message: 'Withdrawal request submitted for approval.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Failed to submit request.' });
  }
});

// ── Admin Endpoints ─────────────────────────────────────────────────────────

router.get('/admin/withdrawals', (req, res) => {
  if (!auth.isAdminRequest(req)) return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  const db = getDb();
  const requests = db.prepare(`
    SELECT w.*, i.name as intern_name, i.email as intern_email 
    FROM withdrawal_requests w
    JOIN intern_accounts i ON w.intern_id = i.id
    ORDER BY w.id DESC
  `).all();
  res.json({ status: 'success', requests });
});

router.post('/admin/withdrawals/update', (req, res) => {
  if (!auth.isAdminRequest(req)) return res.status(401).json({ status: 'error', message: 'Unauthorized' });
  const { id, status, admin_note } = req.body;
  const db = getDb();

  const reqRow = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(id) as any;
  if (!reqRow || reqRow.status !== 'Pending') {
    return res.status(400).json({ status: 'error', message: 'Invalid request or already processed.' });
  }

  const processUpdate = () => {
    if (status === 'Approved') {
      const wallet = getOrCreateWallet(reqRow.intern_id, db);
      if (wallet.cash_balance < reqRow.amount) {
        throw new Error('Intern no longer has sufficient balance.');
      }

      // Deduct balance
      addTransaction(reqRow.intern_id, 'CASH', -reqRow.amount, 'WITHDRAWAL', db, 'withdrawal_requests', id);
      
      // Auto-trigger payout if gateway allows
      const payout = gateway.initiatePayout(reqRow.destination, reqRow.amount, `withdraw_${id}`);
      
      db.prepare('UPDATE withdrawal_requests SET status = "Approved", payout_id = ?, admin_note = ?, updated_at = ? WHERE id = ?')
        .run(payout.payout_id, admin_note || '', nowstr(), id);
    } else {
      db.prepare('UPDATE withdrawal_requests SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?')
        .run(status, admin_note || '', nowstr(), id);
    }
  };

  try {
    db.transaction(processUpdate)();
    res.json({ status: 'success', message: `Withdrawal ${status}.` });
  } catch (error: any) {
    res.status(400).json({ status: 'error', message: error.message });
  }
});

export default router;
