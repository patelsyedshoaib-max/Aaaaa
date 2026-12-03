import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'yos_loyalty.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize the 6 core tables + OTP verification table
db.exec(`
  CREATE TABLE IF NOT EXISTS Customers (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL CHECK(length(full_name) >= 2 AND length(full_name) <= 80),
    mobile_number TEXT NOT NULL UNIQUE CHECK(length(mobile_number) >= 7 AND length(mobile_number) <= 20),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Admins (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL CHECK(length(full_name) >= 2 AND length(full_name) <= 80),
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK(role IN ('admin', 'super_admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS StampCards (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES Customers(id) ON DELETE CASCADE,
    card_number TEXT NOT NULL UNIQUE,
    cycle_number INTEGER NOT NULL DEFAULT 1 CHECK(cycle_number >= 1),
    stamp_count INTEGER NOT NULL DEFAULT 0 CHECK(stamp_count >= 0),
    stamp_limit INTEGER NOT NULL DEFAULT 6 CHECK(stamp_limit >= 6 AND stamp_limit <= 24),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'reset')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Enforce that each customer can only have ONE active loyalty card at any time
  CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_card
    ON StampCards(customer_id) WHERE status = 'active';

  CREATE TABLE IF NOT EXISTS StampHistory (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL REFERENCES StampCards(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES Customers(id) ON DELETE CASCADE,
    admin_id TEXT NOT NULL,
    admin_name TEXT NOT NULL,
    cycle_number INTEGER NOT NULL DEFAULT 1,
    stamp_number INTEGER NOT NULL CHECK(stamp_number >= 1),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS Rewards (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL REFERENCES StampCards(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES Customers(id) ON DELETE CASCADE,
    cycle_number INTEGER NOT NULL DEFAULT 1,
    reward_title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'redeemed')),
    earned_at TEXT NOT NULL DEFAULT (datetime('now')),
    redeemed_at TEXT,
    redeemed_by_admin_id TEXT,
    redeemed_by_admin_name TEXT
  );

  CREATE TABLE IF NOT EXISTS ActivityLogs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    admin_name TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT,
    action_type TEXT NOT NULL CHECK(action_type IN (
      'ADD_STAMP',
      'INCREASE_LIMIT',
      'CLEAR_STAMP',
      'REDEEM_REWARD',
      'START_NEXT_CYCLE',
      'ADMIN_LOGIN',
      'ADMIN_BOOTSTRAP'
    )),
    details TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS OtpChallenges (
    mobile_number TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_stamp_cards_customer ON StampCards(customer_id);
  CREATE INDEX IF NOT EXISTS idx_stamp_history_customer ON StampHistory(customer_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_rewards_customer ON Rewards(customer_id, earned_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON ActivityLogs(created_at DESC);
`);

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateCardNumber(): string {
  const num = crypto.randomInt(100000, 999999);
  return `YOS-${num}`;
}

export function normalizeMobile(input: string): string {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export interface CustomerRow {
  id: string;
  full_name: string;
  mobile_number: string;
  created_at: string;
}

export interface AdminRow {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: string;
  created_at: string;
}

export interface StampCardRow {
  id: string;
  customer_id: string;
  card_number: string;
  cycle_number: number;
  stamp_count: number;
  stamp_limit: number;
  status: 'active' | 'completed' | 'reset';
  created_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface StampHistoryRow {
  id: string;
  card_id: string;
  customer_id: string;
  admin_id: string;
  admin_name: string;
  cycle_number: number;
  stamp_number: number;
  note: string;
  created_at: string;
}

export interface RewardRow {
  id: string;
  card_id: string;
  customer_id: string;
  cycle_number: number;
  reward_title: string;
  status: 'available' | 'redeemed';
  earned_at: string;
  redeemed_at: string | null;
  redeemed_by_admin_id: string | null;
  redeemed_by_admin_name: string | null;
}

export interface ActivityLogRow {
  id: string;
  admin_id: string;
  admin_name: string;
  customer_id: string | null;
  customer_name: string | null;
  action_type: string;
  details: string;
  created_at: string;
}

export function getCustomerFullProfile(customerId: string) {
  const customer = db
    .prepare('SELECT id, full_name, mobile_number, created_at FROM Customers WHERE id = ?')
    .get(customerId) as CustomerRow | undefined;

  if (!customer) return null;

  const activeCard = db
    .prepare(
      `SELECT * FROM StampCards
       WHERE customer_id = ? AND status = 'active'
       ORDER BY cycle_number DESC LIMIT 1`
    )
    .get(customerId) as StampCardRow | undefined;

  const latestCompletedCard = !activeCard
    ? (db
        .prepare(
          `SELECT * FROM StampCards
           WHERE customer_id = ? AND status = 'completed'
           ORDER BY cycle_number DESC LIMIT 1`
        )
        .get(customerId) as StampCardRow | undefined)
    : undefined;

  const currentCard = activeCard ?? latestCompletedCard ?? null;

  const allCards = db
    .prepare(
      `SELECT * FROM StampCards
       WHERE customer_id = ?
       ORDER BY cycle_number DESC, created_at DESC`
    )
    .all(customerId) as StampCardRow[];

  const stampHistory = db
    .prepare(
      `SELECT * FROM StampHistory
       WHERE customer_id = ?
       ORDER BY created_at DESC, stamp_number DESC`
    )
    .all(customerId) as StampHistoryRow[];

  const rewards = db
    .prepare(
      `SELECT * FROM Rewards
       WHERE customer_id = ?
       ORDER BY earned_at DESC`
    )
    .all(customerId) as RewardRow[];

  return {
    customer,
    currentCard,
    completedCards: allCards.filter((c) => c.status === 'completed'),
    allCards,
    stampHistory,
    rewards,
    totalStampsLifetime: stampHistory.length,
  };
}

// Seed realistic sample boutique customers ONLY when database has zero customers
// (No admin accounts are ever seeded with hardcoded passwords)
function seedInitialBoutiqueData() {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM Customers').get() as { count: number };
  if (countRow.count > 0) return;

  const seedTx = db.transaction(() => {
    const now = new Date();
    const daysAgo = (d: number) =>
      new Date(now.getTime() - d * 86400000).toISOString().replace('T', ' ').slice(0, 19);

    // Sample Customer 1: 4 of 6 stamps collected
    const c1 = 'cust_demo_arjun';
    const card1 = 'card_demo_arjun_1';
    db.prepare(
      'INSERT INTO Customers (id, full_name, mobile_number, created_at) VALUES (?, ?, ?, ?)'
    ).run(c1, 'Arjun Mehta', '9876543210', daysAgo(18));
    db.prepare(
      `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status, created_at, updated_at)
       VALUES (?, ?, ?, 1, 4, 6, 'active', ?, ?)`
    ).run(card1, c1, 'YOS-482910', daysAgo(18), daysAgo(2));

    const c1Notes = [
      'Midnight Wool Blazer',
      'Egyptian Cotton Dress Shirt',
      'Silk Jacquard Tie & Pocket Square',
      'Tailored Charcoal Trousers',
    ];
    c1Notes.forEach((note, idx) => {
      db.prepare(
        `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note, created_at)
         VALUES (?, ?, ?, 'sys_store', 'YOS Boutique Desk', 1, ?, ?, ?)`
      ).run(generateId('stmp'), card1, c1, idx + 1, note, daysAgo(18 - idx * 4));
    });

    // Sample Customer 2: Completed 6 of 6 stamps with available reward
    const c2 = 'cust_demo_daniel';
    const card2 = 'card_demo_daniel_1';
    db.prepare(
      'INSERT INTO Customers (id, full_name, mobile_number, created_at) VALUES (?, ?, ?, ?)'
    ).run(c2, 'Daniel Vance', '9123456789', daysAgo(35));
    db.prepare(
      `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status, created_at, completed_at, updated_at)
       VALUES (?, ?, ?, 1, 6, 6, 'completed', ?, ?, ?)`
    ).run(card2, c2, 'YOS-739104', daysAgo(35), daysAgo(1), daysAgo(1));

    const c2Notes = [
      'Double-Breasted Obsidian Suit',
      'Ivory French-Cuff Shirt',
      'Italian Leather Loafers',
      'Cashmere Crewneck Knit',
      'Brushed Gold Cufflinks',
      'Bespoke Linen Jacket',
    ];
    c2Notes.forEach((note, idx) => {
      db.prepare(
        `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note, created_at)
         VALUES (?, ?, ?, 'sys_store', 'YOS Boutique Desk', 1, ?, ?, ?)`
      ).run(generateId('stmp'), card2, c2, idx + 1, note, daysAgo(35 - idx * 6));
    });
    db.prepare(
      `INSERT INTO Rewards (id, card_id, customer_id, cycle_number, reward_title, status, earned_at)
       VALUES (?, ?, ?, 1, 'Complimentary Bespoke Privilege — YOS Signature Reward', 'available', ?)`
    ).run(generateId('rew'), card2, c2, daysAgo(1));

    // Sample Customer 3: Cycle 2 active (completed cycle 1 & redeemed reward)
    const c3 = 'cust_demo_rohan';
    const card3Old = 'card_demo_rohan_1';
    const card3New = 'card_demo_rohan_2';
    db.prepare(
      'INSERT INTO Customers (id, full_name, mobile_number, created_at) VALUES (?, ?, ?, ?)'
    ).run(c3, 'Rohan Kapoor', '9988776655', daysAgo(0));
    db.prepare(
      `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status, created_at, completed_at, updated_at)
       VALUES (?, ?, ?, 1, 6, 6, 'completed', ?, ?, ?)`
    ).run(card3Old, c3, 'YOS-204819', daysAgo(60), daysAgo(10), daysAgo(10));
    db.prepare(
      `INSERT INTO Rewards (id, card_id, customer_id, cycle_number, reward_title, status, earned_at, redeemed_at, redeemed_by_admin_id, redeemed_by_admin_name)
       VALUES (?, ?, ?, 1, 'Complimentary Bespoke Privilege — YOS Signature Reward', 'redeemed', ?, ?, 'sys_store', 'YOS Boutique Desk')`
    ).run(generateId('rew'), card3Old, c3, daysAgo(10), daysAgo(8));
    db.prepare(
      `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status, created_at, updated_at)
       VALUES (?, ?, ?, 2, 2, 6, 'active', ?, ?)`
    ).run(card3New, c3, 'YOS-519382', daysAgo(8), daysAgo(0));

    for (let i = 1; i <= 6; i++) {
      db.prepare(
        `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note, created_at)
         VALUES (?, ?, ?, 'sys_store', 'YOS Boutique Desk', 1, ?, ?, ?)`
      ).run(generateId('stmp'), card3Old, c3, i, `Atelier Purchase #${i}`, daysAgo(60 - i * 8));
    }
    db.prepare(
      `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note, created_at)
       VALUES (?, ?, ?, 'sys_store', 'YOS Boutique Desk', 2, 1, 'Black Merino Turtleneck', ?)`
    ).run(generateId('stmp'), card3New, c3, daysAgo(5));
    db.prepare(
      `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note, created_at)
       VALUES (?, ?, ?, 'sys_store', 'YOS Boutique Desk', 2, 2, 'Tailored Tuxedo Shirt', ?)`
    ).run(generateId('stmp'), card3New, c3, daysAgo(0));

    db.prepare(
      `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details, created_at)
       VALUES (?, 'sys_store', 'YOS Boutique Desk', ?, 'Daniel Vance', 'ADD_STAMP', 'Completed stamp 6/6 on card YOS-739104 — Reward unlocked', ?)`
    ).run(generateId('log'), c2, daysAgo(1));
    db.prepare(
      `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details, created_at)
       VALUES (?, 'sys_store', 'YOS Boutique Desk', ?, 'Rohan Kapoor', 'ADD_STAMP', 'Added stamp 2/6 on card YOS-519382 (Tailored Tuxedo Shirt)', ?)`
    ).run(generateId('log'), c3, daysAgo(0));
  });

  seedTx();
}

seedInitialBoutiqueData();
