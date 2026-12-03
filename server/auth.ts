import crypto from 'crypto';
import type { Response } from 'express';

// Signing key: prefer process.env.SESSION_SECRET, fallback to ephemeral 256-bit runtime key
const SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export interface AuthTokenPayload {
  role: 'customer' | 'admin' | 'admin_gate';
  sub: string;
  name?: string;
  email?: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signToken(
  payload: Omit<AuthTokenPayload, 'iat' | 'exp'>,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: AuthTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${base64UrlEncode(sig)}`;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(encodedPayload)
    .digest();
  const expectedEncoded = base64UrlEncode(expectedSig);

  const a = Buffer.from(encodedSig, 'utf8');
  const b = Buffer.from(expectedEncoded, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as AuthTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedKey = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derived, storedKey);
}

export function hashOtp(mobileNumber: string, code: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${mobileNumber}:${code}`)
    .digest('hex');
}

export function verifyAdminGatePin(pin: string): boolean {
  const configured =
    process.env.ADMIN_ACCESS_PIN && process.env.ADMIN_ACCESS_PIN.trim().length > 0
      ? process.env.ADMIN_ACCESS_PIN.trim()
      : '0000';
  return timingSafeStringEqual(pin.trim(), configured);
}

export function verifyStampSecurityPin(pin: string): boolean {
  const configured =
    process.env.STAMP_SECURITY_PIN && process.env.STAMP_SECURITY_PIN.trim().length > 0
      ? process.env.STAMP_SECURITY_PIN.trim()
      : '0000';
  return timingSafeStringEqual(pin.trim(), configured);
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key) ?? [];
  const recent = existing.filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

// Real-time SSE hub for instant stamp card updates on customer devices
interface StreamTicket {
  customerId: string;
  expiresAt: number;
}

const streamTickets = new Map<string, StreamTicket>();
const customerStreams = new Map<string, Set<Response>>();

export function createStreamTicket(customerId: string): string {
  const ticket = crypto.randomBytes(24).toString('hex');
  streamTickets.set(ticket, {
    customerId,
    expiresAt: Date.now() + 30_000,
  });
  return ticket;
}

export function consumeStreamTicket(ticket: string): string | null {
  const entry = streamTickets.get(ticket);
  streamTickets.delete(ticket);
  if (!entry || entry.expiresAt < Date.now()) {
    return null;
  }
  return entry.customerId;
}

export function registerCustomerStream(customerId: string, res: Response): void {
  let set = customerStreams.get(customerId);
  if (!set) {
    set = new Set<Response>();
    customerStreams.set(customerId, set);
  }
  set.add(res);
}

export function unregisterCustomerStream(customerId: string, res: Response): void {
  const set = customerStreams.get(customerId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    customerStreams.delete(customerId);
  }
}

export function notifyCustomerUpdate(customerId: string, eventType: string, payload: unknown): void {
  const set = customerStreams.get(customerId);
  if (!set || set.size === 0) return;
  const serialized = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(serialized);
    } catch {
      unregisterCustomerStream(customerId, res);
    }
  }
}
