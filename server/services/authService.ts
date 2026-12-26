import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { AdminUser } from '../../shared/types';
import { envConfig, isAdminEnvConfigured } from '../config';
import { appendAuditLog, readSnapshot, runAtomic } from '../db/repository';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export interface AdminTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin';
  exp: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf-8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf-8');
}

export function signAdminToken(admin: { id: string; email: string; name: string }): string {
  const payload: AdminTokenPayload = {
    sub: admin.id,
    email: admin.email,
    name: admin.name,
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', envConfig.authSecret)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminToken(token: string | undefined | null): AdminTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', envConfig.authSecret)
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as AdminTokenPayload;
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSetupStatus(): Promise<{
  setupRequired: boolean;
  envConfigured: boolean;
}> {
  const envConfigured = isAdminEnvConfigured();
  if (envConfigured) {
    return { setupRequired: false, envConfigured: true };
  }
  const snap = await readSnapshot();
  return { setupRequired: snap.admins.length === 0, envConfigured: false };
}

/**
 * One-time secure first-run admin setup.
 * Atomically locks itself once an administrator exists or env credentials are set.
 */
export async function claimInitialAdmin(
  name: string,
  email: string,
  password: string
): Promise<{ admin: Omit<AdminUser, 'passwordHash'>; token: string }> {
  if (isAdminEnvConfigured()) {
    throw new Error('Administrator account is already configured via environment variables.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  const hash = await bcrypt.hash(password, 10);

  return runAtomic((snap) => {
    if (snap.admins.length > 0) {
      throw new Error('Initial administrator setup has already been completed.');
    }
    const nowIso = new Date().toISOString();
    const admin: AdminUser = {
      id: `adm_${Date.now()}`,
      email: normalizedEmail,
      name: name.trim(),
      role: 'admin',
      passwordHash: hash,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    snap.admins.push(admin);
    appendAuditLog(snap, normalizedEmail, 'INITIAL_ADMIN_CREATED', 'admin', 'Initial administrator account claimed.', admin.id);
    const token = signAdminToken(admin);
    return {
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        createdAt: admin.createdAt,
        updatedAt: admin.updatedAt,
      },
      token,
    };
  });
}

/**
 * Authenticate administrator with bcrypt verification + rate limiting.
 * Env-configured INITIAL_ADMIN_EMAIL / INITIAL_ADMIN_PASSWORD always takes precedence.
 */
export async function authenticateAdmin(
  emailRaw: string,
  password: string,
  clientIp: string
): Promise<{ admin: { id: string; email: string; name: string; role: 'admin' }; token: string }> {
  const email = emailRaw.trim().toLowerCase();
  const attemptKey = `login:${clientIp}:${email}`;
  const nowMs = Date.now();

  const snapCheck = await readSnapshot();
  const existingAttempt = snapCheck.loginAttempts.find((a) => a.key === attemptKey);
  if (existingAttempt?.lockedUntil && new Date(existingAttempt.lockedUntil).getTime() > nowMs) {
    const minsLeft = Math.ceil((new Date(existingAttempt.lockedUntil).getTime() - nowMs) / 60000);
    throw new Error(`Too many failed attempts. Please wait ${minsLeft} minute(s) before trying again.`);
  }

  let matchedAdmin: { id: string; email: string; name: string; role: 'admin' } | null = null;

  // Priority 1: Env credentials override any claimed hash
  if (isAdminEnvConfigured() && email === envConfig.initialAdminEmail) {
    const a = Buffer.from(password);
    const b = Buffer.from(envConfig.initialAdminPassword);
    const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (isMatch) {
      matchedAdmin = {
        id: 'adm_env_primary',
        email: envConfig.initialAdminEmail,
        name: 'Salon Administrator',
        role: 'admin',
      };
    }
  } else {
    const dbAdmin = snapCheck.admins.find((a) => a.email.toLowerCase() === email);
    if (dbAdmin) {
      const ok = await bcrypt.compare(password, dbAdmin.passwordHash);
      if (ok) {
        matchedAdmin = {
          id: dbAdmin.id,
          email: dbAdmin.email,
          name: dbAdmin.name,
          role: 'admin',
        };
      }
    }
  }

  if (!matchedAdmin) {
    await runAtomic((snap) => {
      const nowIso = new Date().toISOString();
      let rec = snap.loginAttempts.find((a) => a.key === attemptKey);
      if (!rec) {
        rec = {
          id: `la_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          key: attemptKey,
          failedCount: 0,
          lastAttemptAt: nowIso,
        };
        snap.loginAttempts.push(rec);
      }
      rec.failedCount += 1;
      rec.lastAttemptAt = nowIso;
      if (rec.failedCount >= MAX_FAILED_ATTEMPTS) {
        rec.lockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
      }
      appendAuditLog(snap, email || 'unknown', 'ADMIN_LOGIN_FAILED', 'auth', `Failed login attempt from IP ${clientIp}`);
    });
    throw new Error('Invalid email or password.');
  }

  await runAtomic((snap) => {
    snap.loginAttempts = snap.loginAttempts.filter((a) => a.key !== attemptKey);
    appendAuditLog(snap, matchedAdmin!.email, 'ADMIN_LOGIN_SUCCESS', 'auth', 'Administrator signed in.', matchedAdmin!.id);
  });

  const token = signAdminToken(matchedAdmin);
  return { admin: matchedAdmin, token };
}
