import mongoose from 'mongoose';

export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export async function disconnectDB() {
  await mongoose.connection.close();
}

let connecting = null;

/**
 * For serverless (Vercel): functions are frozen and reused between requests,
 * so connect once and reuse the connection instead of reconnecting on every
 * request. A failed attempt is forgotten so the next request can retry.
 */
export function connectOnce(uri) {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    mongoose.set('strictQuery', true);
    connecting = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).catch((err) => {
      connecting = null;
      throw err;
    });
  }
  return connecting;
}
