import mongoose from 'mongoose';
import { envConfig, isMongoConfigured } from '../config';

let mongoConnected = false;
let connectPromise: Promise<boolean> | null = null;

export async function connectMongoIfConfigured(): Promise<boolean> {
  if (!isMongoConfigured()) {
    return false;
  }
  if (mongoConnected && mongoose.connection.readyState === 1) {
    return true;
  }
  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = mongoose
    .connect(envConfig.mongodbUri, {
      serverSelectionTimeoutMS: 8000,
      maxPoolSize: 10,
    })
    .then(() => {
      mongoConnected = true;
      console.log('[Beautique DB] Connected to MongoDB Atlas via Mongoose');
      return true;
    })
    .catch((err) => {
      mongoConnected = false;
      console.error('[Beautique DB] MongoDB connection failed:', err instanceof Error ? err.message : String(err));
      return false;
    })
    .finally(() => {
      connectPromise = null;
    });

  return connectPromise;
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}
