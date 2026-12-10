import mongoose from "mongoose";
import dns from "dns";

// Use public DNS servers to help resolve SRV records
try {
  dns.setServers(["8.8.8.8", "8.8.4.4", "1.1.1.1"]);
} catch {
  // Ignored if not permitted in this runtime
}

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error(
    "[MongoDB] MONGODB_URI is not set. Configure it in your deployment environment."
  );
}

const isSelfSignedTls =
  MONGODB_URI.startsWith("mongodb://") && MONGODB_URI.includes("tls=true");

const CONN_OPTS: mongoose.ConnectOptions = {
  bufferCommands: false,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  connectTimeoutMS: 10000,
  ...(isSelfSignedTls ? { tlsAllowInvalidCertificates: true } : {}),
};

declare global {
  // eslint-disable-next-line no-var
  var _mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
  };
}

let cached = global._mongooseCache;
if (!cached) {
  cached = global._mongooseCache = { conn: null, promise: null };
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise || mongoose.connection.readyState === 0) {
    cached.promise = (async () => {
      try {
        const m = await mongoose.connect(MONGODB_URI as string, CONN_OPTS);
        console.log(`[MongoDB] ✅ Connected: db=${m.connection.name}`);
        return m;
      } catch (err: any) {
        console.error("[MongoDB] Connection error:", err?.message);
        throw err;
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    cached.conn = null;
    throw e;
  }

  return cached.conn;
}
