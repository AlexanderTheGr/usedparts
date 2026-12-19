import mongoose from 'mongoose';

// Cache απαντήσεων εξωτερικών API (για να μην πληρώνουμε/περιμένουμε ξανά την ίδια κλήση).
const ApiCacheSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: mongoose.Schema.Types.Mixed,
  expiresAt: { type: Date, required: true },
});
ApiCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ApiCache = mongoose.model('ApiCache', ApiCacheSchema);

const inflight = new Map();

/** Πρώτα βάση, μετά η πραγματική κλήση. Τιμές null/σφάλματα δεν αποθηκεύονται. */
export async function cached(key, ttlMs, fn) {
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    const hit = await ApiCache.findOne({ key, expiresAt: { $gt: new Date() } }).lean();
    if (hit) return hit.value;
    const value = await fn();
    if (value != null) {
      await ApiCache.updateOne({ key }, { $set: { value, expiresAt: new Date(Date.now() + ttlMs) } }, { upsert: true });
    }
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export default ApiCache;
