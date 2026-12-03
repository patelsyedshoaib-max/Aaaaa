import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  checkRateLimit,
  consumeStreamTicket,
  createStreamTicket,
  hashOtp,
  hashPassword,
  notifyCustomerUpdate,
  registerCustomerStream,
  signToken,
  timingSafeStringEqual,
  unregisterCustomerStream,
  verifyAdminGatePin,
  verifyPassword,
  verifyStampSecurityPin,
  verifyToken,
} from './server/auth.ts';
import type { AuthTokenPayload } from './server/auth.ts';
import {
  db,
  generateCardNumber,
  generateId,
  getCustomerFullProfile,
  normalizeMobile,
} from './server/db.ts';
import type { AdminRow, CustomerRow, RewardRow, StampCardRow } from './server/db.ts';

interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '64kb' }));

// Security headers (no X-Frame-Options so AI Studio iframe preview works seamlessly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireRole(role: 'customer' | 'admin' | 'admin_gate') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    if (payload.role !== role) {
      res.status(403).json({ error: 'Access denied for this role.' });
      return;
    }
    req.auth = payload;
    next();
  };
}

function hasEnvAdminConfigured(): boolean {
  return Boolean(
    process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length >= 6
  );
}

// ============================================================================
// CUSTOMER AUTHENTICATION & SELF-SERVICE ROUTES
// ============================================================================

app.post('/api/customer/register', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`reg:${ip}`, 15, 60_000)) {
    res.status(429).json({ error: 'Too many registration attempts. Please try again shortly.' });
    return;
  }

  const rawName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const rawMobile = typeof req.body?.mobileNumber === 'string' ? req.body.mobileNumber.trim() : '';
  const mobile = normalizeMobile(rawMobile);

  if (rawName.length < 2 || rawName.length > 80) {
    res.status(400).json({ error: 'Please enter a valid full name (2–80 characters).' });
    return;
  }
  if (mobile.replace(/\D/g, '').length < 7 || mobile.replace(/\D/g, '').length > 15) {
    res.status(400).json({ error: 'Please enter a valid mobile number (7–15 digits).' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM Customers WHERE mobile_number = ?')
    .get(mobile) as { id: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: 'This mobile number is already registered. Please sign in with OTP instead.',
    });
    return;
  }

  const customerId = generateId('cust');
  const cardId = generateId('card');
  const cardNumber = generateCardNumber();

  try {
    const createTx = db.transaction(() => {
      db.prepare(
        'INSERT INTO Customers (id, full_name, mobile_number) VALUES (?, ?, ?)'
      ).run(customerId, rawName, mobile);

      db.prepare(
        `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status)
         VALUES (?, ?, ?, 1, 0, 6, 'active')`
      ).run(cardId, customerId, cardNumber);
    });
    createTx();
  } catch (err) {
    console.error('Customer registration error:', err);
    res.status(500).json({ error: 'Unable to create loyalty account. Please try again.' });
    return;
  }

  const token = signToken({ role: 'customer', sub: customerId, name: rawName }, 60 * 60 * 24 * 7);
  const profile = getCustomerFullProfile(customerId);
  res.status(201).json({ token, profile });
});

app.post('/api/customer/request-otp', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`otp_req:${ip}`, 12, 60_000)) {
    res.status(429).json({ error: 'Too many OTP requests. Please wait a minute.' });
    return;
  }

  const rawMobile = typeof req.body?.mobileNumber === 'string' ? req.body.mobileNumber.trim() : '';
  const mobile = normalizeMobile(rawMobile);
  if (mobile.replace(/\D/g, '').length < 7) {
    res.status(400).json({ error: 'Please enter a valid registered mobile number.' });
    return;
  }

  const customer = db
    .prepare('SELECT id, full_name, mobile_number FROM Customers WHERE mobile_number = ?')
    .get(mobile) as CustomerRow | undefined;

  if (!customer) {
    res.status(404).json({
      error: 'No member found with this mobile number. Please create a new loyalty card.',
    });
    return;
  }

  const otpCode = String(crypto.randomInt(100000, 999999));
  const codeHash = hashOtp(mobile, otpCode);
  const now = Date.now();
  const expiresAt = now + 5 * 60 * 1000;

  db.prepare(
    `INSERT INTO OtpChallenges (mobile_number, code_hash, expires_at, attempts, created_at)
     VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(mobile_number) DO UPDATE SET
       code_hash = excluded.code_hash,
       expires_at = excluded.expires_at,
       attempts = 0,
       created_at = excluded.created_at`
  ).run(mobile, codeHash, expiresAt, now);

  // Return previewCode so users can test real OTP authentication without an external SMS gateway
  res.json({
    sent: true,
    expiresInSeconds: 300,
    customerFirstName: customer.full_name.split(' ')[0],
    previewOtp: otpCode,
  });
});

app.post('/api/customer/verify-otp', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`otp_ver:${ip}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many verification attempts. Please wait a moment.' });
    return;
  }

  const rawMobile = typeof req.body?.mobileNumber === 'string' ? req.body.mobileNumber.trim() : '';
  const rawOtp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  const mobile = normalizeMobile(rawMobile);

  if (!mobile || !/^\d{6}$/.test(rawOtp)) {
    res.status(400).json({ error: 'Enter the 6-digit verification code.' });
    return;
  }

  const challenge = db
    .prepare('SELECT * FROM OtpChallenges WHERE mobile_number = ?')
    .get(mobile) as
    | { mobile_number: string; code_hash: string; expires_at: number; attempts: number }
    | undefined;

  if (!challenge) {
    res.status(400).json({ error: 'No active verification code. Please request a new OTP.' });
    return;
  }

  if (Date.now() > challenge.expires_at) {
    db.prepare('DELETE FROM OtpChallenges WHERE mobile_number = ?').run(mobile);
    res.status(400).json({ error: 'Verification code expired. Please request a new OTP.' });
    return;
  }

  if (challenge.attempts >= 5) {
    db.prepare('DELETE FROM OtpChallenges WHERE mobile_number = ?').run(mobile);
    res.status(429).json({ error: 'Too many failed attempts. Please request a new OTP.' });
    return;
  }

  const candidateHash = hashOtp(mobile, rawOtp);
  if (!timingSafeStringEqual(candidateHash, challenge.code_hash)) {
    db.prepare('UPDATE OtpChallenges SET attempts = attempts + 1 WHERE mobile_number = ?').run(
      mobile
    );
    res.status(401).json({ error: 'Incorrect verification code. Please try again.' });
    return;
  }

  db.prepare('DELETE FROM OtpChallenges WHERE mobile_number = ?').run(mobile);

  const customer = db
    .prepare('SELECT id, full_name, mobile_number FROM Customers WHERE mobile_number = ?')
    .get(mobile) as CustomerRow | undefined;

  if (!customer) {
    res.status(404).json({ error: 'Account no longer exists.' });
    return;
  }

  const token = signToken(
    { role: 'customer', sub: customer.id, name: customer.full_name },
    60 * 60 * 24 * 7
  );
  const profile = getCustomerFullProfile(customer.id);
  res.json({ token, profile });
});

app.get('/api/customer/me', requireRole('customer'), (req: AuthenticatedRequest, res: Response) => {
  const customerId = req.auth!.sub;
  const profile = getCustomerFullProfile(customerId);
  if (!profile) {
    res.status(404).json({ error: 'Member profile not found.' });
    return;
  }
  res.json({ profile });
});

app.post(
  '/api/customer/stream-ticket',
  requireRole('customer'),
  (req: AuthenticatedRequest, res: Response) => {
    const ticket = createStreamTicket(req.auth!.sub);
    res.json({ ticket });
  }
);

app.get('/api/customer/stream', (req: Request, res: Response) => {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  const customerId = consumeStreamTicket(ticket);
  if (!customerId) {
    res.status(401).json({ error: 'Invalid or expired stream ticket.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  registerCustomerStream(customerId, res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregisterCustomerStream(customerId, res);
  });
});

// ============================================================================
// HIDDEN ADMIN GATE & SEPARATE ADMIN AUTHENTICATION ROUTES
// ============================================================================

app.post('/api/admin/verify-gate-pin', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`gate:${ip}`, 10, 60_000)) {
    res.status(429).json({ error: 'Too many PIN attempts. Please wait one minute.' });
    return;
  }

  const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
  if (!verifyAdminGatePin(pin)) {
    res.status(401).json({ error: 'Invalid Security PIN.' });
    return;
  }

  const adminCount = (
    db.prepare('SELECT COUNT(*) as count FROM Admins').get() as { count: number }
  ).count;
  const needsBootstrap = !hasEnvAdminConfigured() && adminCount === 0;

  // Short-lived gate token (15 minutes) required to reach admin login/bootstrap
  const gateToken = signToken({ role: 'admin_gate', sub: 'gate_verified' }, 60 * 15);
  res.json({ verified: true, gateToken, needsBootstrap });
});

app.get(
  '/api/admin/auth-status',
  requireRole('admin_gate'),
  (_req: AuthenticatedRequest, res: Response) => {
    const adminCount = (
      db.prepare('SELECT COUNT(*) as count FROM Admins').get() as { count: number }
    ).count;
    const needsBootstrap = !hasEnvAdminConfigured() && adminCount === 0;
    res.json({ needsBootstrap });
  }
);

app.post(
  '/api/admin/bootstrap',
  requireRole('admin_gate'),
  (req: AuthenticatedRequest, res: Response) => {
    if (hasEnvAdminConfigured()) {
      res.status(403).json({
        error: 'Admin credentials are managed via server environment configuration.',
      });
      return;
    }

    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Admin name must be between 2 and 80 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid admin email address.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const adminId = generateId('adm');
    const passwordHash = hashPassword(password);

    try {
      const claimTx = db.transaction(() => {
        const count = (
          db.prepare('SELECT COUNT(*) as count FROM Admins').get() as { count: number }
        ).count;
        if (count > 0) {
          return false;
        }
        db.prepare(
          `INSERT INTO Admins (id, full_name, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'super_admin')`
        ).run(adminId, fullName, email, passwordHash);

        db.prepare(
          `INSERT INTO ActivityLogs (id, admin_id, admin_name, action_type, details)
           VALUES (?, ?, ?, 'ADMIN_BOOTSTRAP', ?)`
        ).run(generateId('log'), adminId, fullName, `Initialized primary store admin (${email})`);
        return true;
      });

      const created = claimTx();
      if (!created) {
        res.status(403).json({
          error: 'An admin account has already been set up. Please sign in instead.',
        });
        return;
      }
    } catch (err) {
      console.error('Admin bootstrap error:', err);
      res.status(500).json({ error: 'Failed to create admin account.' });
      return;
    }

    const token = signToken(
      { role: 'admin', sub: adminId, name: fullName, email },
      60 * 60 * 8
    );
    res.status(201).json({
      token,
      admin: { id: adminId, fullName, email, role: 'super_admin' },
    });
  }
);

app.post(
  '/api/admin/login',
  requireRole('admin_gate'),
  (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`admin_login:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait one minute.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    // Environment-configured admin always takes priority if set
    if (hasEnvAdminConfigured()) {
      const envEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@yosmenswear.com').toLowerCase();
      const envPassword = process.env.ADMIN_PASSWORD!.trim();

      if (
        timingSafeStringEqual(email, envEmail) &&
        timingSafeStringEqual(password, envPassword)
      ) {
        const adminId = 'adm_env_primary';
        const fullName = 'YOS Store Director';
        db.prepare(
          `INSERT INTO ActivityLogs (id, admin_id, admin_name, action_type, details)
           VALUES (?, ?, ?, 'ADMIN_LOGIN', ?)`
        ).run(generateId('log'), adminId, fullName, `Admin signed in (${envEmail})`);

        const token = signToken(
          { role: 'admin', sub: adminId, name: fullName, email: envEmail },
          60 * 60 * 8
        );
        res.json({
          token,
          admin: { id: adminId, fullName, email: envEmail, role: 'super_admin' },
        });
        return;
      }
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }

    const admin = db
      .prepare('SELECT * FROM Admins WHERE email = ?')
      .get(email) as AdminRow | undefined;

    if (!admin || !verifyPassword(password, admin.password_hash)) {
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    db.prepare(
      `INSERT INTO ActivityLogs (id, admin_id, admin_name, action_type, details)
       VALUES (?, ?, ?, 'ADMIN_LOGIN', ?)`
    ).run(generateId('log'), admin.id, admin.full_name, `Admin signed in (${admin.email})`);

    const token = signToken(
      { role: 'admin', sub: admin.id, name: admin.full_name, email: admin.email },
      60 * 60 * 8
    );

    res.json({
      token,
      admin: {
        id: admin.id,
        fullName: admin.full_name,
        email: admin.email,
        role: admin.role,
      },
    });
  }
);

// ============================================================================
// PROTECTED ADMIN DASHBOARD & STAMP MANAGEMENT ROUTES
// ============================================================================

app.get('/api/admin/me', requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  res.json({
    admin: {
      id: req.auth!.sub,
      fullName: req.auth!.name ?? 'Store Admin',
      email: req.auth!.email ?? '',
    },
  });
});

app.get('/api/admin/stats', requireRole('admin'), (_req: AuthenticatedRequest, res: Response) => {
  const totalCustomers = (
    db.prepare('SELECT COUNT(*) as count FROM Customers').get() as { count: number }
  ).count;

  const totalActiveCards = (
    db.prepare("SELECT COUNT(*) as count FROM StampCards WHERE status = 'active'").get() as {
      count: number;
    }
  ).count;

  const totalStampsGiven = (
    db.prepare('SELECT COUNT(*) as count FROM StampHistory').get() as { count: number }
  ).count;

  const totalCompletedCards = (
    db.prepare("SELECT COUNT(*) as count FROM StampCards WHERE status = 'completed'").get() as {
      count: number;
    }
  ).count;

  const totalRewardsRedeemed = (
    db.prepare("SELECT COUNT(*) as count FROM Rewards WHERE status = 'redeemed'").get() as {
      count: number;
    }
  ).count;

  const todaysNewCustomers = (
    db
      .prepare("SELECT COUNT(*) as count FROM Customers WHERE date(created_at) = date('now')")
      .get() as { count: number }
  ).count;

  res.json({
    stats: {
      totalCustomers,
      totalActiveCards,
      totalStampsGiven,
      totalCompletedCards,
      totalRewardsRedeemed,
      todaysNewCustomers,
    },
  });
});

app.get('/api/admin/customers', requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  let rows: Array<{
    id: string;
    full_name: string;
    mobile_number: string;
    created_at: string;
    card_id: string | null;
    card_number: string | null;
    cycle_number: number | null;
    stamp_count: number | null;
    stamp_limit: number | null;
    card_status: string | null;
    available_rewards: number;
    completed_cycles: number;
  }>;

  const baseSelect = `
    SELECT
      c.id,
      c.full_name,
      c.mobile_number,
      c.created_at,
      sc.id AS card_id,
      sc.card_number,
      sc.cycle_number,
      sc.stamp_count,
      sc.stamp_limit,
      sc.status AS card_status,
      (SELECT COUNT(*) FROM Rewards r WHERE r.customer_id = c.id AND r.status = 'available') AS available_rewards,
      (SELECT COUNT(*) FROM StampCards sc2 WHERE sc2.customer_id = c.id AND sc2.status = 'completed') AS completed_cycles
    FROM Customers c
    LEFT JOIN StampCards sc ON sc.id = (
      SELECT id FROM StampCards
      WHERE customer_id = c.id
      ORDER BY CASE WHEN status = 'active' THEN 0 WHEN status = 'completed' THEN 1 ELSE 2 END, cycle_number DESC
      LIMIT 1
    )
  `;

  if (q.length > 0) {
    const likePattern = `%${q}%`;
    rows = db
      .prepare(
        `${baseSelect}
         WHERE c.full_name LIKE ? OR c.mobile_number LIKE ? OR sc.card_number LIKE ?
         ORDER BY c.created_at DESC`
      )
      .all(likePattern, likePattern, likePattern) as typeof rows;
  } else {
    rows = db.prepare(`${baseSelect} ORDER BY c.created_at DESC`).all() as typeof rows;
  }

  res.json({ customers: rows });
});

app.get(
  '/api/admin/customers/:id',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const customerId = req.params.id;
    const profile = getCustomerFullProfile(customerId);
    if (!profile) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ profile });
  }
);

// ADD STAMP (BACKEND PIN LOCKED)
app.post(
  '/api/admin/customers/:id/stamps',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`stamp_pin:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many stamp attempts. Please wait briefly.' });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const note =
      typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';

    if (!verifyStampSecurityPin(pin)) {
      res.status(403).json({ error: 'Incorrect Stamp Security PIN. Stamp was not added.' });
      return;
    }

    const customerId = req.params.id;
    const customer = db
      .prepare('SELECT id, full_name FROM Customers WHERE id = ?')
      .get(customerId) as { id: string; full_name: string } | undefined;

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const activeCard = db
      .prepare(
        "SELECT * FROM StampCards WHERE customer_id = ? AND status = 'active' LIMIT 1"
      )
      .get(customerId) as StampCardRow | undefined;

    if (!activeCard) {
      res.status(400).json({
        error:
          'This customer card is already completed. Start the next stamp cycle or increase the stamp limit first.',
      });
      return;
    }

    if (activeCard.stamp_count >= activeCard.stamp_limit) {
      res.status(400).json({
        error: 'Card has reached its current stamp limit.',
      });
      return;
    }

    const newCount = activeCard.stamp_count + 1;
    const isNowCompleted = newCount >= activeCard.stamp_limit;
    const adminId = req.auth!.sub;
    const adminName = req.auth!.name ?? 'Store Admin';

    const addTx = db.transaction(() => {
      if (isNowCompleted) {
        db.prepare(
          `UPDATE StampCards
           SET stamp_count = ?, status = 'completed', completed_at = datetime('now'), updated_at = datetime('now')
           WHERE id = ?`
        ).run(newCount, activeCard.id);

        db.prepare(
          `INSERT INTO Rewards (id, card_id, customer_id, cycle_number, reward_title, status)
           VALUES (?, ?, ?, ?, 'Complimentary Bespoke Privilege — YOS Signature Reward', 'available')`
        ).run(generateId('rew'), activeCard.id, customerId, activeCard.cycle_number);
      } else {
        db.prepare(
          `UPDATE StampCards
           SET stamp_count = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(newCount, activeCard.id);
      }

      db.prepare(
        `INSERT INTO StampHistory (id, card_id, customer_id, admin_id, admin_name, cycle_number, stamp_number, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        generateId('stmp'),
        activeCard.id,
        customerId,
        adminId,
        adminName,
        activeCard.cycle_number,
        newCount,
        note || `Boutique Stamp #${newCount}`
      );

      db.prepare(
        `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details)
         VALUES (?, ?, ?, ?, ?, 'ADD_STAMP', ?)`
      ).run(
        generateId('log'),
        adminId,
        adminName,
        customerId,
        customer.full_name,
        `Added stamp ${newCount}/${activeCard.stamp_limit} on card ${activeCard.card_number}${
          note ? ` (${note})` : ''
        }${isNowCompleted ? ' — Card completed & reward unlocked' : ''}`
      );
    });

    addTx();

    const profile = getCustomerFullProfile(customerId);
    notifyCustomerUpdate(customerId, 'stamp_update', {
      type: isNowCompleted ? 'CARD_COMPLETED' : 'STAMP_ADDED',
      stampCount: newCount,
      stampLimit: activeCard.stamp_limit,
      profile,
    });

    res.json({
      success: true,
      completed: isNowCompleted,
      stampCount: newCount,
      stampLimit: activeCard.stamp_limit,
      profile,
    });
  }
);

// INCREASE STAMP LIMIT (BACKEND PIN LOCKED)
app.post(
  '/api/admin/customers/:id/increase-limit',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const newLimit = Number(req.body?.newLimit);

    if (!verifyStampSecurityPin(pin)) {
      res.status(403).json({ error: 'Incorrect Security PIN. Stamp limit was not changed.' });
      return;
    }

    if (!Number.isInteger(newLimit) || newLimit < 7 || newLimit > 24) {
      res.status(400).json({
        error: 'New stamp limit must be a whole number between 7 and 24.',
      });
      return;
    }

    const customerId = req.params.id;
    const customer = db
      .prepare('SELECT id, full_name FROM Customers WHERE id = ?')
      .get(customerId) as { id: string; full_name: string } | undefined;

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    // Allow increasing limit on active card, or reactivating the latest completed card if limit is increased above current count
    const targetCard = db
      .prepare(
        `SELECT * FROM StampCards
         WHERE customer_id = ? AND status IN ('active', 'completed')
         ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, cycle_number DESC
         LIMIT 1`
      )
      .get(customerId) as StampCardRow | undefined;

    if (!targetCard) {
      res.status(404).json({ error: 'No loyalty card found for this customer.' });
      return;
    }

    if (newLimit <= targetCard.stamp_limit) {
      res.status(400).json({
        error: `New limit must be greater than the current limit (${targetCard.stamp_limit}).`,
      });
      return;
    }

    const adminId = req.auth!.sub;
    const adminName = req.auth!.name ?? 'Store Admin';

    const updateTx = db.transaction(() => {
      const nextStatus = targetCard.stamp_count < newLimit ? 'active' : targetCard.status;
      db.prepare(
        `UPDATE StampCards
         SET stamp_limit = ?, status = ?, completed_at = CASE WHEN ? = 'active' THEN NULL ELSE completed_at END, updated_at = datetime('now')
         WHERE id = ?`
      ).run(newLimit, nextStatus, nextStatus, targetCard.id);

      db.prepare(
        `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details)
         VALUES (?, ?, ?, ?, ?, 'INCREASE_LIMIT', ?)`
      ).run(
        generateId('log'),
        adminId,
        adminName,
        customerId,
        customer.full_name,
        `Increased stamp limit on card ${targetCard.card_number} from ${targetCard.stamp_limit} to ${newLimit} (existing ${targetCard.stamp_count} stamps preserved)`
      );
    });

    updateTx();

    const profile = getCustomerFullProfile(customerId);
    notifyCustomerUpdate(customerId, 'stamp_update', {
      type: 'LIMIT_INCREASED',
      stampLimit: newLimit,
      profile,
    });

    res.json({ success: true, newLimit, profile });
  }
);

// CLEAR STAMP / RESET CARD (BACKEND PIN LOCKED, PRESERVES HISTORY)
app.post(
  '/api/admin/customers/:id/clear-stamps',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 140) : '';

    if (!verifyStampSecurityPin(pin)) {
      res.status(403).json({ error: 'Incorrect Security PIN. Stamps were not cleared.' });
      return;
    }

    const customerId = req.params.id;
    const customer = db
      .prepare('SELECT id, full_name FROM Customers WHERE id = ?')
      .get(customerId) as { id: string; full_name: string } | undefined;

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const targetCard = db
      .prepare(
        `SELECT * FROM StampCards
         WHERE customer_id = ? AND status IN ('active', 'completed')
         ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, cycle_number DESC
         LIMIT 1`
      )
      .get(customerId) as StampCardRow | undefined;

    if (!targetCard) {
      res.status(404).json({ error: 'No loyalty card found to clear.' });
      return;
    }

    const adminId = req.auth!.sub;
    const adminName = req.auth!.name ?? 'Store Admin';
    const previousCount = targetCard.stamp_count;

    const clearTx = db.transaction(() => {
      // Keep StampHistory & Rewards intact for full auditability; reset stamp_count to 0 on active card
      db.prepare(
        `UPDATE StampCards
         SET stamp_count = 0, status = 'active', completed_at = NULL, updated_at = datetime('now')
         WHERE id = ?`
      ).run(targetCard.id);

      db.prepare(
        `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details)
         VALUES (?, ?, ?, ?, ?, 'CLEAR_STAMP', ?)`
      ).run(
        generateId('log'),
        adminId,
        adminName,
        customerId,
        customer.full_name,
        `Cleared ${previousCount}/${targetCard.stamp_limit} stamps on card ${targetCard.card_number}${
          reason ? ` — Reason: ${reason}` : ''
        } (historical records preserved)`
      );
    });

    clearTx();

    const profile = getCustomerFullProfile(customerId);
    notifyCustomerUpdate(customerId, 'stamp_update', {
      type: 'STAMPS_CLEARED',
      profile,
    });

    res.json({ success: true, profile });
  }
);

// START NEXT STAMP CYCLE AFTER CARD COMPLETION (BACKEND PIN LOCKED)
app.post(
  '/api/admin/customers/:id/start-next-cycle',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    if (!verifyStampSecurityPin(pin)) {
      res.status(403).json({ error: 'Incorrect Security PIN.' });
      return;
    }

    const customerId = req.params.id;
    const customer = db
      .prepare('SELECT id, full_name FROM Customers WHERE id = ?')
      .get(customerId) as { id: string; full_name: string } | undefined;

    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const existingActive = db
      .prepare("SELECT id FROM StampCards WHERE customer_id = ? AND status = 'active'")
      .get(customerId) as { id: string } | undefined;

    if (existingActive) {
      res.status(400).json({ error: 'Customer already has an active loyalty card.' });
      return;
    }

    const latestCard = db
      .prepare(
        'SELECT * FROM StampCards WHERE customer_id = ? ORDER BY cycle_number DESC LIMIT 1'
      )
      .get(customerId) as StampCardRow | undefined;

    const nextCycle = (latestCard?.cycle_number ?? 0) + 1;
    const newCardId = generateId('card');
    const newCardNumber = generateCardNumber();
    const adminId = req.auth!.sub;
    const adminName = req.auth!.name ?? 'Store Admin';

    const cycleTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO StampCards (id, customer_id, card_number, cycle_number, stamp_count, stamp_limit, status)
         VALUES (?, ?, ?, ?, 0, 6, 'active')`
      ).run(newCardId, customerId, newCardNumber, nextCycle);

      db.prepare(
        `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details)
         VALUES (?, ?, ?, ?, ?, 'START_NEXT_CYCLE', ?)`
      ).run(
        generateId('log'),
        adminId,
        adminName,
        customerId,
        customer.full_name,
        `Started Cycle #${nextCycle} with new active card ${newCardNumber} (6 slots)`
      );
    });

    cycleTx();

    const profile = getCustomerFullProfile(customerId);
    notifyCustomerUpdate(customerId, 'stamp_update', {
      type: 'NEW_CYCLE_STARTED',
      profile,
    });

    res.json({ success: true, profile });
  }
);

// REDEEM REWARD (BACKEND PIN LOCKED)
app.post(
  '/api/admin/rewards/:rewardId/redeem',
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    if (!verifyStampSecurityPin(pin)) {
      res.status(403).json({ error: 'Incorrect Security PIN.' });
      return;
    }

    const rewardId = req.params.rewardId;
    const reward = db
      .prepare('SELECT * FROM Rewards WHERE id = ?')
      .get(rewardId) as RewardRow | undefined;

    if (!reward) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }
    if (reward.status === 'redeemed') {
      res.status(400).json({ error: 'This reward has already been redeemed.' });
      return;
    }

    const customer = db
      .prepare('SELECT id, full_name FROM Customers WHERE id = ?')
      .get(reward.customer_id) as { id: string; full_name: string } | undefined;

    const adminId = req.auth!.sub;
    const adminName = req.auth!.name ?? 'Store Admin';

    const redeemTx = db.transaction(() => {
      db.prepare(
        `UPDATE Rewards
         SET status = 'redeemed', redeemed_at = datetime('now'), redeemed_by_admin_id = ?, redeemed_by_admin_name = ?
         WHERE id = ?`
      ).run(adminId, adminName, rewardId);

      db.prepare(
        `INSERT INTO ActivityLogs (id, admin_id, admin_name, customer_id, customer_name, action_type, details)
         VALUES (?, ?, ?, ?, ?, 'REDEEM_REWARD', ?)`
      ).run(
        generateId('log'),
        adminId,
        adminName,
        reward.customer_id,
        customer?.full_name ?? 'Customer',
        `Redeemed reward "${reward.reward_title}" (Cycle #${reward.cycle_number})`
      );
    });

    redeemTx();

    const profile = getCustomerFullProfile(reward.customer_id);
    notifyCustomerUpdate(reward.customer_id, 'stamp_update', {
      type: 'REWARD_REDEEMED',
      profile,
    });

    res.json({ success: true, profile });
  }
);

app.get(
  '/api/admin/activity-logs',
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const logs = db
      .prepare('SELECT * FROM ActivityLogs ORDER BY created_at DESC LIMIT 100')
      .all();
    res.json({ logs });
  }
);

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVER
// ============================================================================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`YOS MEN'S WEAR Loyalty Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
