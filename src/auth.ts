/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import type { Request, Response } from 'express';
import * as config from './config.ts';
import { getDb, nowstr } from './db.ts';

export function getSessionTokenFromRequest(req: Request) {
  return req.cookies?.dbert_session || req.headers['x-session-token'];
}

export function getCurrentUser(req: Request) {
  const token = getSessionTokenFromRequest(req);
  if (!token) return null;

  const db = getDb();
  const session = db.prepare('SELECT * FROM user_sessions WHERE session_token = ? AND expires_at > datetime("now")').get(token) as any;
  return session || null;
}

export function requireRole(role: string) {
  return (req: Request, res: Response, next: Function) => {
    const user = getCurrentUser(req);
    if (!user || user.role !== role) {
      return res.status(401).json({ status: 'error', message: 'Unauthorized' });
    }
    (req as any).user = user;
    next();
  };
}

export function getInternFromSession(req: Request) {
  const user = getCurrentUser(req);
  if (!user || user.role !== 'intern') return null;

  const db = getDb();
  return db.prepare('SELECT * FROM intern_accounts WHERE email = ?').get(user.email) as any;
}

export function getMentorFromSession(req: Request) {
  const user = getCurrentUser(req);
  if (!user || user.role !== 'mentor') return null;

  const db = getDb();
  return db.prepare('SELECT * FROM mentors WHERE email = ?').get(user.email) as any;
}

export function getCompanyFromSession(req: Request) {
  const user = getCurrentUser(req);
  if (!user || user.role !== 'company') return null;

  const db = getDb();
  return db.prepare('SELECT * FROM companies WHERE contact_email = ?').get(user.email) as any;
}

export function isAdminRequest(req: Request) {
  const key = req.query.key || req.headers['x-admin-key'];
  return key === config.ADMIN_KEY;
}

export function createSession(email: string, role: string) {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + config.SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  
  db.prepare('INSERT INTO user_sessions (email, role, session_token, expires_at) VALUES (?, ?, ?, ?)')
    .run(email, role, token, expiresAt);
    
  return token;
}

export function invalidateSession(token: string) {
  const db = getDb();
  db.prepare('DELETE FROM user_sessions WHERE session_token = ?').run(token);
}

export function sanitizePrompt(text: string): string {
  // Strips emails, 10-digit phones, UPI IDs (@), and card-like digit sequences
  let sanitized = text;
  sanitized = sanitized.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]');
  sanitized = sanitized.replace(/\b\d{10}\b/g, '[PHONE]');
  sanitized = sanitized.replace(/[a-zA-Z0-9._-]+@[a-zA-Z]{2,}/g, '[UPI]');
  sanitized = sanitized.replace(/\b(?:\d[ -]?){13,16}\b/g, '[CARD]');
  return sanitized;
}

export function hashPassword(p: string): string {
  return crypto.createHash('sha256').update(p).digest('hex');
}

export function generatePassword(n: number = 10): string {
  return crypto.randomBytes(n).toString('hex').slice(0, n);
}

// Legacy Helpers (Section 5.4)
export function normalizeDomain(raw: string): string | null {
  const lower = raw.toLowerCase().trim();
  const alias = config.DOMAIN_ALIASES[lower];
  if (alias) return alias;
  if (config.VALID_DOMAINS.includes(raw)) return raw;
  return null;
}

export function calculateIntentScore(data: any): number {
  // Funnel intent score (device metadata based)
  let score = 0;
  if (data.visit_count > 1) score += 20;
  if (data.time_on_page > 60) score += 20;
  if (data.referrer && data.referrer !== '') score += 10;
  // ... rest of the logic simplified for now
  return Math.min(score, 100);
}

export function assignMentorEmail(domain: string): string | null {
  const db = getDb();
  const mentors = db.prepare('SELECT email FROM mentors WHERE domain = ? AND is_active = 1').all() as any[];
  if (mentors.length === 0) return null;
  // Round-robin or random for now
  return mentors[Math.floor(Math.random() * mentors.length)].email;
}

export function _relativeTime(ts: string): string {
  const date = new Date(ts);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffDay > 0) return `${diffDay} days ago`;
  if (diffHour > 0) return `${diffHour} hours ago`;
  if (diffMin > 0) return `${diffMin} minutes ago`;
  return 'just now';
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (Array.isArray(forwarded)) return forwarded[0];
  if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || '';
}
