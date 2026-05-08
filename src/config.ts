/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import dotenv from 'dotenv';
dotenv.config();

// Core
export const DB_FILE = process.env.DB_FILE || 'dbert.db';
export const UPLOAD_FOLDER = process.env.UPLOAD_FOLDER || 'uploads';
export const SESSION_SECRET = process.env.FLASK_SECRET_KEY || 'digitalblinc2026secretkey';
export const NODE_ENV = process.env.NODE_ENV || 'production';

// SMTP
export const SMTP_HOST = process.env.SMTP_HOST || 'smtp-relay.gmail.com';
export const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587');
export const SMTP_USER = process.env.SMTP_USER || 'talents@dbert.online';
export const SMTP_PASS = process.env.SMTP_PASS || '';
export const FROM_EMAIL = process.env.FROM_EMAIL || 'talents@dbert.online';
export const FROM_NAME = process.env.FROM_NAME || 'DBERT HR Team';

// Admin
export const ADMIN_KEY = process.env.ADMIN_KEY || 'dbert_admin_2026';

// Payment gateway
export const PAYMENT_PROVIDER = (process.env.PAYMENT_PROVIDER || 'upi') as 'upi' | 'easybuzz';
export const UPI_ID = process.env.UPI_ID || 'Q681021429@ybl';
export const UPI_AMOUNT = parseInt(process.env.UPI_AMOUNT || '499');
export const EASYBUZZ_KEY = process.env.EASYBUZZ_KEY || '';
export const EASYBUZZ_SALT = process.env.EASYBUZZ_SALT || '';
export const EASYBUZZ_ENV = (process.env.EASYBUZZ_ENV || 'test') as 'test' | 'prod';

// Batch
export const BATCH_START_DATE = process.env.BATCH_START_DATE || '2026-05-11';
export const BATCH_LABEL = process.env.BATCH_LABEL || '11 May 2026';

// Validation constants
export const VALID_DOMAINS = [
  "AI Agent Development",
  "Data Analyst",
  "Full Stack Development",
  "Python Automation",
];

export const VALID_COURSES = [
  "B.Tech", "B.E.", "BCA", "B.Sc", "BBA", "B.Com",
  "M.Tech", "MCA", "M.Sc", "MBA", "Diploma", "Other",
];

export const VALID_SEMESTERS = [
  "1st Semester", "2nd Semester", "3rd Semester", "4th Semester",
  "5th Semester", "6th Semester", "7th Semester", "8th Semester", "Graduate",
];

export const VALID_YEARS = Array.from({ length: 9 }, (_, i) => (2024 + i).toString());

export const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "yopmail.com", "trashmail.com", "sharklasers.com", "dispostable.com",
  "mintemail.com", "maildrop.cc", "getnada.com", "temp-mail.org",
  "tempmailo.com", "emailondeck.com", "throwawaymail.com", "fakeinbox.com",
  "moakt.com", "mytemp.email", "tmpmail.org", "tempmail.dev",
]);

export const DOMAIN_ALIASES: Record<string, string> = {
  "ai agent": "AI Agent Development",
  "ai agent development": "AI Agent Development",
  "ai": "AI Agent Development",
  "data analyst": "Data Analyst",
  "data analysis": "Data Analyst",
  "data": "Data Analyst",
  "full stack": "Full Stack Development",
  "full stack development": "Full Stack Development",
  "fullstack": "Full Stack Development",
  "web": "Full Stack Development",
  "python": "Python Automation",
  "python automation": "Python Automation",
  "python automantion": "Python Automation",
};

// Application status constants
export const STATUS_APPLY_PENDING = "Apply Pending";
export const STATUS_UNDER_REVIEW = "Under Review";
export const STATUS_ON_HOLD = "On Hold";
export const STATUS_SELECTED = "Selected";
export const STATUS_ENROLLMENT_PENDING = "Enrollment Pending";
export const STATUS_ENROLLED = "Enrolled";
export const STATUS_ACCEPTED = "Accepted";
export const STATUS_REJECTED = "Rejected";

export const VALID_STATUSES = new Set([
  STATUS_APPLY_PENDING, STATUS_UNDER_REVIEW, STATUS_ON_HOLD,
  STATUS_SELECTED, STATUS_ENROLLMENT_PENDING, STATUS_ENROLLED,
  STATUS_ACCEPTED, STATUS_REJECTED,
]);

// Economy
export const PLATFORM_FEE_PCT = parseInt(process.env.PLATFORM_FEE_PCT || '20');
export const MIN_WITHDRAWAL_CASH = parseInt(process.env.MIN_WITHDRAWAL_CASH || '200');
export const MIN_WITHDRAWAL_MENTOR = parseInt(process.env.MIN_WITHDRAWAL_MENTOR || '500');
export const REFERRAL_PLATFORM_COINS = parseInt(process.env.REFERRAL_PLATFORM_COINS || '100');
export const REFERRAL_CASH_COINS = parseInt(process.env.REFERRAL_CASH_COINS || '50');

// Attendance thresholds
export const ATTENDANCE_PRESENT_SECONDS = 600;    // 10 minutes
export const ATTENDANCE_PARTIAL_SECONDS = 180;    // 3 minutes
export const ATTENDANCE_MAX_SECONDS_PER_DAY = 43200; // 12-hour cap

// Engagement ping safeguards
export const PING_MAX_DELTA_SECONDS = 60;   // max seconds credited per ping
export const PING_MIN_INTERVAL_SECONDS = 30;  // minimum seconds between accepted pings

// Session
export const SESSION_DAYS = 7;
export const ALLOWED_EXT = ["png", "jpg", "jpeg", "pdf"];

// YouTube Tutorial System
export const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || '';
export const YOUTUBE_MAX_RESULTS = parseInt(process.env.YOUTUBE_MAX_RESULTS || '5');
export const TUTORIAL_AD_COIN_REWARD = parseInt(process.env.TUTORIAL_AD_COIN_REWARD || '10');

// LLM
export const AI_PROVIDER_PRIORITY = ['groq_free', 'google_gemini_free', 'mistral_free', 'dbert_own'];
export const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
export const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY || '';
export const DBERT_LLM_API_KEY = process.env.DBERT_LLM_API_KEY || '';
export const DBERT_LLM_BASE_URL = process.env.DBERT_LLM_BASE_URL || '';

// AI rate limits (per user per day)
export const AI_INTERN_DAILY_LIMIT = 10;
export const AI_MENTOR_DAILY_LIMIT = 20;

// AdSense
export const ADSENSE_PUBLISHER_ID = process.env.ADSENSE_PUBLISHER_ID || '';
export const ADSENSE_REWARD_AD_UNIT_ID = process.env.ADSENSE_REWARD_AD_UNIT_ID || '';
export const ADSENSE_BANNER_AD_UNIT_ID = process.env.ADSENSE_BANNER_AD_UNIT_ID || '';
