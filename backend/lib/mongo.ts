import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || 'agente';

if (!MONGODB_URI) {
  throw new Error('Falta la variable de entorno MONGODB_URI');
}

/**
 * Conexión cacheada a Mongo para evitar abrir múltiples conexiones
 * en hot-reload de Next (App Router / serverless).
 */
interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var _mongoose: MongooseCache | undefined;
}

const cached: MongooseCache = global._mongoose ?? { conn: null, promise: null };
global._mongoose = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(MONGODB_URI!, {
        bufferCommands: false,
        dbName: MONGODB_DB,
      })
      .then((m) => m);
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
