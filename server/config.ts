import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral in-memory fallback avoids hardcoded signing keys when AUTH_SECRET is unset
const EPHEMERAL_AUTH_SECRET = crypto.randomBytes(32).toString('hex');

export const envConfig = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  authSecret: (process.env.AUTH_SECRET || '').trim() || EPHEMERAL_AUTH_SECRET,
  openRouterApiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
  openRouterModel: (process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini').trim(),
  initialAdminEmail: (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase(),
  initialAdminPassword: (process.env.INITIAL_ADMIN_PASSWORD || '').trim(),
  appUrl: (process.env.APP_URL || 'http://localhost:3000').trim(),
};

export function isMongoConfigured(): boolean {
  return Boolean(envConfig.mongodbUri);
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(envConfig.openRouterApiKey);
}

export function isAdminEnvConfigured(): boolean {
  return Boolean(envConfig.initialAdminEmail && envConfig.initialAdminPassword);
}
