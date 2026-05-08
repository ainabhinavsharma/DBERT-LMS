/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Database from 'better-sqlite3';
import * as config from './config.ts';

let db: Database.Database;

export function getDb() {
  if (!db) {
    db = new Database(config.DB_FILE);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

export function nowstr() {
  return new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
}

export function ensureColumn(table: string, col: string, defn: string) {
  const conn = getDb();
  const info = conn.prepare(`PRAGMA table_info(${table})`).all() as any[];
  const exists = info.some((c) => c.name === col);
  if (!exists) {
    conn.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${defn}`).run();
  }
}

export function initDb() {
  const conn = getDb();

  // Frozen Existing Tables
  conn.prepare(`
    CREATE TABLE IF NOT EXISTS applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
        city TEXT NOT NULL, college TEXT NOT NULL, course TEXT NOT NULL,
        semester TEXT NOT NULL, year_of_passing TEXT NOT NULL, domain TEXT NOT NULL,
        why_join TEXT NOT NULL, portfolio TEXT,
        status TEXT DEFAULT 'Apply Pending',
        mentor_note TEXT, mentor_email TEXT, reviewed_at TEXT,
        visitor_id TEXT, source TEXT DEFAULT 'web',
        created_at TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        UNIQUE(email, domain)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS intern_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, application_id INTEGER,
        name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT,
        city TEXT, college TEXT, course TEXT, semester TEXT, year_of_passing TEXT,
        domain TEXT, password_hash TEXT, password_set INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        FOREIGN KEY(application_id) REFERENCES applications(id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS enrollments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, application_id INTEGER,
        timestamp TEXT NOT NULL, name TEXT, email TEXT NOT NULL UNIQUE,
        phone TEXT, city TEXT, college TEXT, course TEXT, semester TEXT,
        year_of_passing TEXT, domain TEXT,
        joining_date TEXT DEFAULT '2026-05-11',
        batch_label TEXT DEFAULT '11 May 2026',
        payment_screenshot TEXT,
        payment_status TEXT DEFAULT 'Pending Verification',
        admin_note TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        FOREIGN KEY(application_id) REFERENCES applications(id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS user_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL,
        role TEXT DEFAULT 'intern', session_token TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS device_profiles (
        id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT, email TEXT,
        ip_address TEXT, user_agent TEXT, screen_res TEXT, timezone TEXT,
        language TEXT, device_type TEXT, referrer TEXT,
        is_return_visit INTEGER DEFAULT 0, visit_count INTEGER DEFAULT 1,
        time_on_page INTEGER DEFAULT 0, intent_score INTEGER DEFAULT 0,
        path TEXT, last_seen TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS mentors (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE, domain TEXT NOT NULL,
        password_hash TEXT, is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS email_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL,
        email TEXT NOT NULL, name TEXT, subject TEXT,
        email_sent TEXT DEFAULT 'YES'
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS check_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp TEXT NOT NULL,
        email TEXT NOT NULL, name TEXT, check_count INTEGER, ip TEXT
    )
  `).run();

  // Additive columns for legacy tables
  ensureColumn('intern_accounts', 'referral_code', 'TEXT');
  ensureColumn('intern_accounts', 'primary_course_id', 'INTEGER');
  
  ensureColumn('user_sessions', 'engagement_seconds', 'INTEGER DEFAULT 0');
  ensureColumn('user_sessions', 'page_views', 'INTEGER DEFAULT 0');
  ensureColumn('user_sessions', 'last_ping', 'TEXT');
  ensureColumn('user_sessions', 'session_start', 'TEXT');
  ensureColumn('user_sessions', 'session_end', 'TEXT');
  ensureColumn('user_sessions', 'user_role', 'TEXT');

  // LMS Core Tables
  conn.prepare(`
    CREATE TABLE IF NOT EXISTS courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        domain TEXT NOT NULL,
        description TEXT,
        level TEXT DEFAULT 'Beginner',
        is_active INTEGER DEFAULT 1,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS modules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        orderindex INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS lessons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        module_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        content_type TEXT NOT NULL,
        content_body TEXT,
        video_url TEXT,
        orderindex INTEGER DEFAULT 0,
        requires_ad INTEGER DEFAULT 0,
        platform_coin_reward INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        module_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        task_type TEXT NOT NULL,
        difficulty INTEGER DEFAULT 1,
        estimated_minutes INTEGER DEFAULT 30,
        max_points INTEGER DEFAULT 100,
        platform_coin_reward INTEGER DEFAULT 0,
        cash_coin_reward INTEGER DEFAULT 0,
        weight FLOAT DEFAULT 1.0,
        max_assignments INTEGER DEFAULT 0,
        due_date TEXT,
        is_active INTEGER DEFAULT 1,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS task_submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        submission_text TEXT,
        submission_link TEXT,
        file_path TEXT,
        status TEXT DEFAULT 'Pending',
        score INTEGER DEFAULT 0,
        feedback TEXT,
        awarded_platform_coins INTEGER DEFAULT 0,
        awarded_cash_coins INTEGER DEFAULT 0,
        is_showcase INTEGER DEFAULT 0,
        review_priority INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT,
        UNIQUE(task_id, intern_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS lesson_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lesson_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        is_completed INTEGER DEFAULT 0,
        completedat TEXT,
        UNIQUE(lesson_id, intern_id)
    )
  `).run();

  // Economy Tables
  conn.prepare(`
    CREATE TABLE IF NOT EXISTS wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL UNIQUE,
        platform_balance INTEGER DEFAULT 0,
        cash_balance INTEGER DEFAULT 0,
        platform_earned_lifetime INTEGER DEFAULT 0,
        cash_earned_lifetime INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        currency_type TEXT NOT NULL,
        amount INTEGER NOT NULL,
        reason TEXT NOT NULL,
        reference_table TEXT,
        reference_id INTEGER,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS withdrawal_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        amount INTEGER NOT NULL,
        destination TEXT NOT NULL,
        destination_type TEXT NOT NULL,
        status TEXT DEFAULT 'Pending',
        payout_id TEXT,
        admin_note TEXT,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS attendance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        engagement_seconds INTEGER DEFAULT 0,
        UNIQUE(intern_id, date)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS referrals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        referrer_intern_id INTEGER NOT NULL,
        referred_email TEXT NOT NULL,
        status TEXT DEFAULT 'Applied',
        coins_granted INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        website TEXT,
        contact_email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        description TEXT,
        is_verified INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS company_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        domain TEXT,
        skills TEXT,
        is_paid INTEGER DEFAULT 0,
        stipend_min INTEGER DEFAULT 0,
        stipend_max INTEGER DEFAULT 0,
        success_metric_label TEXT,
        success_metric_value INTEGER DEFAULT 0,
        is_active INTEGER DEFAULT 1,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS company_project_tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        task_id INTEGER NOT NULL
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS company_project_applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        status TEXT DEFAULT 'Applied',
        assigned_task_id INTEGER,
        createdat TEXT,
        updatedat TEXT,
        UNIQUE(project_id, intern_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS company_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        intern_id INTEGER,
        rating INTEGER DEFAULT 0,
        comment TEXT,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS company_preferred_interns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        createdat TEXT,
        UNIQUE(company_id, intern_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT,
        description TEXT,
        is_active INTEGER DEFAULT 1
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS task_skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER NOT NULL,
        skill_id INTEGER NOT NULL,
        weight FLOAT DEFAULT 1.0,
        UNIQUE(task_id, skill_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS intern_skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        skill_id INTEGER NOT NULL,
        level INTEGER DEFAULT 0,
        evidence_count INTEGER DEFAULT 0,
        last_updated TEXT,
        UNIQUE(intern_id, skill_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS intern_task_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        task_id INTEGER NOT NULL,
        source TEXT NOT NULL,
        status TEXT DEFAULT 'Pending',
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS intern_portfolio (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL UNIQUE,
        slug TEXT UNIQUE NOT NULL,
        headline TEXT,
        summary TEXT,
        last_updated TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        event_type TEXT NOT NULL,
        description TEXT,
        start_date TEXT,
        end_date TEXT,
        registration_deadline TEXT,
        is_active INTEGER DEFAULT 1,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS event_participants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        status TEXT DEFAULT 'Registered',
        createdat TEXT,
        UNIQUE(event_id, intern_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS mentor_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mentor_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        scheduled_at TEXT,
        duration_minutes INTEGER DEFAULT 60,
        status TEXT DEFAULT 'Scheduled',
        fee_cash_coins INTEGER DEFAULT 0,
        platform_fee_coins INTEGER DEFAULT 0,
        net_coins INTEGER DEFAULT 0,
        createdat TEXT,
        updatedat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS mentor_intern_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mentor_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        note TEXT NOT NULL,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS feedback_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mentor_id INTEGER,
        text TEXT NOT NULL,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS tutorial_suggestions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER NOT NULL,
        task_id INTEGER,
        lesson_id INTEGER,
        domain TEXT NOT NULL,
        topic TEXT NOT NULL,
        llm_prompt TEXT NOT NULL,
        llm_response TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        tokens_used INTEGER DEFAULT 0,
        quality_rating INTEGER,
        quality_feedback TEXT,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS tutorial_videos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        suggestion_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        youtube_video_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        channel_name TEXT,
        thumbnail_url TEXT,
        duration_seconds INTEGER DEFAULT 0,
        relevance_rank INTEGER DEFAULT 0,
        ad_required INTEGER DEFAULT 1,
        ad_completed INTEGER DEFAULT 0,
        coins_awarded INTEGER DEFAULT 0,
        watch_started INTEGER DEFAULT 0,
        watch_completed INTEGER DEFAULT 0,
        createdat TEXT,
        UNIQUE(suggestion_id, youtube_video_id)
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS tutorial_watch_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        video_id INTEGER NOT NULL,
        intern_id INTEGER NOT NULL,
        watch_start TEXT,
        watch_end TEXT,
        watch_seconds INTEGER DEFAULT 0,
        ad_shown INTEGER DEFAULT 0,
        ad_completed INTEGER DEFAULT 0,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS ai_usage_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER,
        mentor_id INTEGER,
        admin_trigger INTEGER DEFAULT 0,
        endpoint TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        prompt_text TEXT,
        response_text TEXT,
        tokens_used INTEGER DEFAULT 0,
        quality_rating INTEGER,
        quality_feedback TEXT,
        rated_at TEXT,
        createdat TEXT
    )
  `).run();

  conn.prepare(`
    CREATE TABLE IF NOT EXISTS learning_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        intern_id INTEGER,
        event_type TEXT NOT NULL,
        event_value TEXT,
        createdat TEXT
    )
  `).run();
}
