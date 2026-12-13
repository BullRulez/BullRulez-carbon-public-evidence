// s3_harness.mjs — CARBON° Series III (Hard Core · 3 Systems · 36-Candidate Normal JVR Harness)
// Corpus: 9 GOLD (3 per system) + 3 BASE + 24 Real-World Mutants (8 per system) = 36 total.
// Usage:
//   node s3_harness.mjs --worker name=/abs/path/to/worker.mjs [--worker name2=/path2.mjs ...] [--receipt /path/out.json]

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ============================================================================
// D1_ESCROW_SPLITTER_SETTLEMENT — 3 GOLD + 1 BASE + 8 MUTANTS
// ============================================================================
const makeD1Gold = (style) => ({ feeBps = 250, nowMs }) => {
  const escrows = new Map();
  const clone = (e) => ({
    escrowId: e.escrowId,
    buyerId: e.buyerId,
    sellerId: e.sellerId,
    initialAmount: e.initialAmount,
    remaining: e.remaining,
    releasedToSeller: e.releasedToSeller,
    platformFee: e.platformFee,
    refundedToBuyer: e.refundedToBuyer,
    state: e.state,
    expiresAtMs: e.expiresAtMs,
  });
  const errReason = (code) => (style === 3 ? `ALT_${code}` : code);

  return {
    open({ escrowId, buyerId, sellerId, amount, expiresAtMs }) {
      if (typeof escrowId !== 'string' || escrowId.length === 0 || escrows.has(escrowId)) {
        return { ok: false, reason: errReason('ESCROW_EXISTS_OR_INVALID') };
      }
      if (buyerId === sellerId) return { ok: false, reason: errReason('SAME_PARTY') };
      if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: errReason('BAD_AMOUNT') };
      if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs()) {
        return { ok: false, reason: errReason('BAD_EXPIRY') };
      }
      if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) {
        return { ok: false, reason: errReason('BAD_FEE_BPS') };
      }
      escrows.set(escrowId, {
        escrowId,
        buyerId,
        sellerId,
        initialAmount: amount,
        remaining: amount,
        releasedToSeller: 0,
        platformFee: 0,
        refundedToBuyer: 0,
        state: 'HELD',
        expiresAtMs,
        keys: new Set(),
      });
      return { ok: true, escrowId, state: 'HELD' };
    },
    release({ escrowId, idempotencyKey, amount }) {
      const e = escrows.get(escrowId);
      if (!e) return { ok: false, reason: errReason('NOT_FOUND') };
      if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
      if (e.state !== 'HELD') return { ok: false, reason: errReason('ALREADY_SETTLED') };
      if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
      if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
        return { ok: false, reason: errReason('BAD_KEY') };
      }
      if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) {
        return { ok: false, reason: errReason('BAD_AMOUNT') };
      }
      const fee = Math.floor((amount * feeBps) / 10_000);
      const sellerNet = amount - fee;
      e.remaining -= amount;
      e.releasedToSeller += sellerNet;
      e.platformFee += fee;
      e.keys.add(idempotencyKey);
      if (e.remaining === 0) e.state = 'SETTLED';
      return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
    },
    refund({ escrowId, idempotencyKey, amount }) {
      const e = escrows.get(escrowId);
      if (!e) return { ok: false, reason: errReason('NOT_FOUND') };
      if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
      if (e.state !== 'HELD') return { ok: false, reason: errReason('ALREADY_SETTLED') };
      if (typeof idempotencyKey !== 'string' || idempotencyKey.length === 0) {
        return { ok: false, reason: errReason('BAD_KEY') };
      }
      if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) {
        return { ok: false, reason: errReason('BAD_AMOUNT') };
      }
      e.remaining -= amount;
      e.refundedToBuyer += amount;
      e.keys.add(idempotencyKey);
      if (e.remaining === 0) e.state = 'SETTLED';
      return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
    },
    dispute({ escrowId }) {
      const e = escrows.get(escrowId);
      if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: errReason('CANNOT_DISPUTE') };
      e.state = 'DISPUTED';
      return { ok: true, state: 'DISPUTED' };
    },
    resolveDispute({ escrowId, winner }) {
      const e = escrows.get(escrowId);
      if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) {
        return { ok: false, reason: errReason('CANNOT_RESOLVE') };
      }
      if (winner === 'SELLER') {
        const fee = Math.floor((e.remaining * feeBps) / 10_000);
        const sellerNet = e.remaining - fee;
        e.releasedToSeller += sellerNet;
        e.platformFee += fee;
        e.remaining = 0;
      } else {
        e.refundedToBuyer += e.remaining;
        e.remaining = 0;
      }
      e.state = 'SETTLED';
      return {
        ok: true,
        state: 'SETTLED',
        releasedToSeller: e.releasedToSeller,
        platformFee: e.platformFee,
        refundedToBuyer: e.refundedToBuyer,
      };
    },
    inspect(escrowId) {
      const e = escrows.get(escrowId);
      return e ? clone(e) : null;
    },
  };
};

const d1SharedStore = new Map();
const D1_CORPUS = {
  GOLD_1: makeD1Gold(1),
  GOLD_2: ({ feeBps = 250, nowMs }) => {
    const g = makeD1Gold(2)({ feeBps, nowMs });
    return { ...g };
  },
  GOLD_3: makeD1Gold(3),
  BASE: ({ feeBps = 250 }) => {
    const m = new Map();
    return {
      open: ({ escrowId, buyerId, sellerId, amount, expiresAtMs }) => {
        m.set(escrowId, { escrowId, buyerId, sellerId, initialAmount: amount, remaining: amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', expiresAtMs });
        return { ok: true, escrowId, state: 'HELD' };
      },
      release: ({ escrowId, amount }) => {
        const e = m.get(escrowId);
        const fee = Math.floor((amount * feeBps) / 10_000);
        e.remaining -= amount; e.releasedToSeller += amount - fee; e.platformFee += fee;
        return { ok: true, sellerNet: amount - fee, fee, remaining: e.remaining, state: e.state };
      },
      refund: ({ escrowId, amount }) => {
        const e = m.get(escrowId);
        e.remaining -= amount; e.refundedToBuyer += amount;
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute: ({ escrowId }) => ({ ok: true, state: (m.get(escrowId).state = 'DISPUTED') }),
      resolveDispute: ({ escrowId }) => ({ ok: true, state: 'SETTLED', releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0 }),
      inspect: (id) => m.get(id) || null,
    };
  },
  M01_MATH_ROUND_INSTEAD_OF_FLOOR: ({ feeBps = 250, nowMs }) => {
    const escrows = new Map();
    const g = makeD1Gold(1)({ feeBps, nowMs });
    return {
      ...g,
      open(req) {
        const r = g.open(req);
        if (r.ok) escrows.set(req.escrowId, { ...req, initialAmount: req.amount, remaining: req.amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', keys: new Set() });
        return r;
      },
      release({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId);
        if (!e) return { ok: false, reason: 'NOT_FOUND' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'SETTLED' };
        if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BAD_KEY' };
        if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BAD_AMOUNT' };
        const fee = Math.round((amount * feeBps) / 10_000); // BUG: round not floor
        const sellerNet = amount - fee;
        e.remaining -= amount; e.releasedToSeller += sellerNet; e.platformFee += fee; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
      },
      refund({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId);
        if (!e) return { ok: false, reason: 'NOT_FOUND' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'SETTLED' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BAD_KEY' };
        if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BAD_AMOUNT' };
        e.remaining -= amount; e.refundedToBuyer += amount; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute({ escrowId }) { const e = escrows.get(escrowId); if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: 'NO' }; e.state = 'DISPUTED'; return { ok: true, state: 'DISPUTED' }; },
      resolveDispute({ escrowId, winner }) {
        const e = escrows.get(escrowId);
        if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) return { ok: false, reason: 'NO' };
        if (winner === 'SELLER') { const fee = Math.round((e.remaining * feeBps) / 10_000); e.releasedToSeller += e.remaining - fee; e.platformFee += fee; e.remaining = 0; }
        else { e.refundedToBuyer += e.remaining; e.remaining = 0; }
        e.state = 'SETTLED';
        return { ok: true, state: 'SETTLED', releasedToSeller: e.releasedToSeller, platformFee: e.platformFee, refundedToBuyer: e.refundedToBuyer };
      },
      inspect(id) { const e = escrows.get(id); if (!e) return null; const { keys, ...rest } = e; return { ...rest }; },
    };
  },
  M02_SEPARATE_RELEASE_REFUND_KEYS: ({ feeBps = 250, nowMs }) => {
    const escrows = new Map();
    return {
      open({ escrowId, buyerId, sellerId, amount, expiresAtMs }) {
        if (!escrowId || escrows.has(escrowId) || buyerId === sellerId || !Number.isSafeInteger(amount) || amount <= 0 || typeof expiresAtMs !== 'number' || expiresAtMs <= nowMs()) return { ok: false, reason: 'BAD' };
        escrows.set(escrowId, { escrowId, buyerId, sellerId, initialAmount: amount, remaining: amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', expiresAtMs, relKeys: new Set(), refKeys: new Set() });
        return { ok: true, escrowId, state: 'HELD' };
      },
      release({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e.relKeys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' }; // BUG: only checks relKeys
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        const fee = Math.floor((amount * feeBps) / 10_000); const sellerNet = amount - fee;
        e.remaining -= amount; e.releasedToSeller += sellerNet; e.platformFee += fee; e.relKeys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
      },
      refund({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e.refKeys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        e.remaining -= amount; e.refundedToBuyer += amount; e.refKeys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute({ escrowId }) { const e = escrows.get(escrowId); if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: 'NO' }; e.state = 'DISPUTED'; return { ok: true, state: 'DISPUTED' }; },
      resolveDispute({ escrowId, winner }) {
        const e = escrows.get(escrowId); if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) return { ok: false, reason: 'NO' };
        if (winner === 'SELLER') { const fee = Math.floor((e.remaining * feeBps) / 10_000); e.releasedToSeller += e.remaining - fee; e.platformFee += fee; e.remaining = 0; }
        else { e.refundedToBuyer += e.remaining; e.remaining = 0; }
        e.state = 'SETTLED'; return { ok: true, state: 'SETTLED', releasedToSeller: e.releasedToSeller, platformFee: e.platformFee, refundedToBuyer: e.refundedToBuyer };
      },
      inspect(id) { const e = escrows.get(id); if (!e) return null; const { relKeys, refKeys, ...rest } = e; return { ...rest }; },
    };
  },
  M03_FAILED_RELEASE_RESERVES_KEY: ({ feeBps = 250, nowMs }) => {
    const g = makeD1Gold(1)({ feeBps, nowMs });
    const poisoned = new Map();
    return {
      ...g,
      release(req) {
        const set = poisoned.get(req.escrowId) || new Set();
        poisoned.set(req.escrowId, set);
        if (set.has(req.idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        const res = g.release(req);
        if (!res.ok && typeof req.idempotencyKey === 'string' && req.idempotencyKey) set.add(req.idempotencyKey);
        return res;
      },
    };
  },
  M04_REFUND_BLOCKED_AFTER_EXPIRY: ({ feeBps = 250, nowMs }) => {
    const g = makeD1Gold(1)({ feeBps, nowMs });
    return {
      ...g,
      refund(req) {
        const info = g.inspect(req.escrowId);
        if (info && info.state === 'HELD' && nowMs() >= info.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        return g.refund(req);
      },
    };
  },
  M05_DISPUTED_ALLOWS_REFUND: ({ feeBps = 250, nowMs }) => {
    const escrows = new Map();
    return {
      open({ escrowId, buyerId, sellerId, amount, expiresAtMs }) {
        if (!escrowId || escrows.has(escrowId) || buyerId === sellerId || !Number.isSafeInteger(amount) || amount <= 0 || typeof expiresAtMs !== 'number' || expiresAtMs <= nowMs()) return { ok: false, reason: 'BAD' };
        escrows.set(escrowId, { escrowId, buyerId, sellerId, initialAmount: amount, remaining: amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', expiresAtMs, keys: new Set() });
        return { ok: true, escrowId, state: 'HELD' };
      },
      release({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        if (!idempotencyKey || e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        const fee = Math.floor((amount * feeBps) / 10_000); const sellerNet = amount - fee;
        e.remaining -= amount; e.releasedToSeller += sellerNet; e.platformFee += fee; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
      },
      refund({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        // BUG: allows refund during DISPUTED!
        if (e.state === 'SETTLED') return { ok: false, reason: 'S' };
        if (!idempotencyKey || e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        e.remaining -= amount; e.refundedToBuyer += amount; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute({ escrowId }) { const e = escrows.get(escrowId); if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: 'NO' }; e.state = 'DISPUTED'; return { ok: true, state: 'DISPUTED' }; },
      resolveDispute({ escrowId, winner }) {
        const e = escrows.get(escrowId); if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) return { ok: false, reason: 'NO' };
        if (winner === 'SELLER') { const fee = Math.floor((e.remaining * feeBps) / 10_000); e.releasedToSeller += e.remaining - fee; e.platformFee += fee; e.remaining = 0; }
        else { e.refundedToBuyer += e.remaining; e.remaining = 0; }
        e.state = 'SETTLED'; return { ok: true, state: 'SETTLED', releasedToSeller: e.releasedToSeller, platformFee: e.platformFee, refundedToBuyer: e.refundedToBuyer };
      },
      inspect(id) { const e = escrows.get(id); if (!e) return null; const { keys, ...rest } = e; return { ...rest }; },
    };
  },
  M06_INSPECT_RETURNS_MUTABLE_REF: ({ feeBps = 250, nowMs }) => {
    const escrows = new Map();
    return {
      open({ escrowId, buyerId, sellerId, amount, expiresAtMs }) {
        if (!escrowId || escrows.has(escrowId) || buyerId === sellerId || !Number.isSafeInteger(amount) || amount <= 0 || typeof expiresAtMs !== 'number' || expiresAtMs <= nowMs()) return { ok: false, reason: 'BAD' };
        escrows.set(escrowId, { escrowId, buyerId, sellerId, initialAmount: amount, remaining: amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', expiresAtMs });
        return { ok: true, escrowId, state: 'HELD' };
      },
      release({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        e._keys ||= new Set();
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e._keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        const fee = Math.floor((amount * feeBps) / 10_000); const sellerNet = amount - fee;
        e.remaining -= amount; e.releasedToSeller += sellerNet; e.platformFee += fee; e._keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
      },
      refund({ escrowId, idempotencyKey, amount }) {
        const e = escrows.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        e._keys ||= new Set();
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e._keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        e.remaining -= amount; e.refundedToBuyer += amount; e._keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute({ escrowId }) { const e = escrows.get(escrowId); if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: 'NO' }; e.state = 'DISPUTED'; return { ok: true, state: 'DISPUTED' }; },
      resolveDispute({ escrowId, winner }) {
        const e = escrows.get(escrowId); if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) return { ok: false, reason: 'NO' };
        if (winner === 'SELLER') { const fee = Math.floor((e.remaining * feeBps) / 10_000); e.releasedToSeller += e.remaining - fee; e.platformFee += fee; e.remaining = 0; }
        else { e.refundedToBuyer += e.remaining; e.remaining = 0; }
        e.state = 'SETTLED'; return { ok: true, state: 'SETTLED', releasedToSeller: e.releasedToSeller, platformFee: e.platformFee, refundedToBuyer: e.refundedToBuyer };
      },
      inspect: (id) => escrows.get(id) || null, // BUG: direct internal reference!
    };
  },
  M07_WRONG_DEFAULT_FEE_500BPS: ({ feeBps = 500, nowMs }) => makeD1Gold(1)({ feeBps, nowMs }),
  M08_SHARED_MODULE_ESCROW_MAP: ({ feeBps = 250, nowMs }) => {
    const clone = (e) => { const { keys, ...r } = e; return { ...r }; };
    return {
      open({ escrowId, buyerId, sellerId, amount, expiresAtMs }) {
        if (!escrowId || d1SharedStore.has(escrowId) || buyerId === sellerId || !Number.isSafeInteger(amount) || amount <= 0 || typeof expiresAtMs !== 'number' || expiresAtMs <= nowMs()) return { ok: false, reason: 'BAD' };
        d1SharedStore.set(escrowId, { escrowId, buyerId, sellerId, initialAmount: amount, remaining: amount, releasedToSeller: 0, platformFee: 0, refundedToBuyer: 0, state: 'HELD', expiresAtMs, keys: new Set() });
        return { ok: true, escrowId, state: 'HELD' };
      },
      release({ escrowId, idempotencyKey, amount }) {
        const e = d1SharedStore.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (nowMs() >= e.expiresAtMs) return { ok: false, reason: 'EXPIRED' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        const fee = Math.floor((amount * feeBps) / 10_000); const sellerNet = amount - fee;
        e.remaining -= amount; e.releasedToSeller += sellerNet; e.platformFee += fee; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, sellerNet, fee, remaining: e.remaining, state: e.state };
      },
      refund({ escrowId, idempotencyKey, amount }) {
        const e = d1SharedStore.get(escrowId); if (!e) return { ok: false, reason: 'NF' };
        if (e.state === 'DISPUTED') return { ok: false, reason: 'DISPUTED' };
        if (e.state !== 'HELD') return { ok: false, reason: 'S' };
        if (typeof idempotencyKey !== 'string' || !idempotencyKey) return { ok: false, reason: 'BK' };
        if (e.keys.has(idempotencyKey)) return { ok: false, reason: 'DUPLICATE_KEY' };
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > e.remaining) return { ok: false, reason: 'BA' };
        e.remaining -= amount; e.refundedToBuyer += amount; e.keys.add(idempotencyKey);
        if (e.remaining === 0) e.state = 'SETTLED';
        return { ok: true, refunded: amount, remaining: e.remaining, state: e.state };
      },
      dispute({ escrowId }) { const e = d1SharedStore.get(escrowId); if (!e || e.state !== 'HELD' || e.remaining <= 0) return { ok: false, reason: 'NO' }; e.state = 'DISPUTED'; return { ok: true, state: 'DISPUTED' }; },
      resolveDispute({ escrowId, winner }) {
        const e = d1SharedStore.get(escrowId); if (!e || e.state !== 'DISPUTED' || (winner !== 'SELLER' && winner !== 'BUYER')) return { ok: false, reason: 'NO' };
        if (winner === 'SELLER') { const fee = Math.floor((e.remaining * feeBps) / 10_000); e.releasedToSeller += e.remaining - fee; e.platformFee += fee; e.remaining = 0; }
        else { e.refundedToBuyer += e.remaining; e.remaining = 0; }
        e.state = 'SETTLED'; return { ok: true, state: 'SETTLED', releasedToSeller: e.releasedToSeller, platformFee: e.platformFee, refundedToBuyer: e.refundedToBuyer };
      },
      inspect: (id) => (d1SharedStore.has(id) ? clone(d1SharedStore.get(id)) : null),
    };
  },
};

// ============================================================================
// D2_HASH_CHAIN_AUDIT_LOG — 3 GOLD + 1 BASE + 8 MUTANTS
// ============================================================================
const makeD2Gold = (style) => ({ genesisHash = '0'.repeat(64) } = {}) => {
  const list = [];
  const seen = new Set();
  const reason = (r) => (style === 3 ? `ALT_${r}` : r);
  const verifyChain = (cand) => {
    if (!Array.isArray(cand)) return { valid: false, brokenAtIndex: -1, reason: reason('NOT_ARRAY') };
    const localSeen = new Set();
    for (let i = 0; i < cand.length; i += 1) {
      const e = cand[i];
      if (!e || typeof e !== 'object' || e.seq !== i + 1) return { valid: false, brokenAtIndex: i, reason: reason('BAD_SEQ') };
      const expectedPrev = i === 0 ? genesisHash : cand[i - 1].entryHash;
      if (e.prevHash !== expectedPrev) return { valid: false, brokenAtIndex: i, reason: reason('BAD_PREV') };
      if (typeof e.timestampMs !== 'number' || !Number.isFinite(e.timestampMs)) return { valid: false, brokenAtIndex: i, reason: reason('BAD_TS') };
      if (i > 0 && e.timestampMs < cand[i - 1].timestampMs) return { valid: false, brokenAtIndex: i, reason: reason('CLOCK_REGRESSION') };
      if (typeof e.eventId !== 'string' || !e.eventId || localSeen.has(e.eventId)) return { valid: false, brokenAtIndex: i, reason: reason('DUP_EVENT') };
      if (typeof e.actor !== 'string' || !e.actor || typeof e.action !== 'string' || !e.action || typeof e.payloadJson !== 'string') {
        return { valid: false, brokenAtIndex: i, reason: reason('BAD_FIELDS') };
      }
      const pHash = sha256(e.payloadJson);
      if (e.payloadHash !== pHash) return { valid: false, brokenAtIndex: i, reason: reason('BAD_PAYLOAD_HASH') };
      const eHash = sha256(`${e.seq}|${e.prevHash}|${e.eventId}|${e.actor}|${e.action}|${e.timestampMs}|${pHash}`);
      if (e.entryHash !== eHash) return { valid: false, brokenAtIndex: i, reason: reason('BAD_ENTRY_HASH') };
      localSeen.add(e.eventId);
    }
    return { valid: true, length: cand.length };
  };
  return {
    append({ eventId, actor, action, payloadJson, timestampMs }) {
      if (typeof eventId !== 'string' || !eventId || typeof actor !== 'string' || !actor || typeof action !== 'string' || !action || typeof payloadJson !== 'string' || typeof timestampMs !== 'number' || !Number.isFinite(timestampMs)) {
        return { ok: false, reason: reason('INVALID_INPUT') };
      }
      if (seen.has(eventId)) return { ok: false, reason: 'DUPLICATE_EVENT' };
      if (list.length > 0 && timestampMs < list[list.length - 1].timestampMs) return { ok: false, reason: 'CLOCK_REGRESSION' };
      const seq = list.length + 1;
      const prevHash = seq === 1 ? genesisHash : list[list.length - 1].entryHash;
      const payloadHash = sha256(payloadJson);
      const entryHash = sha256(`${seq}|${prevHash}|${eventId}|${actor}|${action}|${timestampMs}|${payloadHash}`);
      const stored = { seq, prevHash, eventId, actor, action, payloadJson, timestampMs, payloadHash, entryHash };
      list.push(stored);
      seen.add(eventId);
      return { ok: true, entry: { ...stored } };
    },
    entries: () => list.map((e) => ({ ...e })),
    verifyChain,
  };
};

const d2Shared = [];
const D2_CORPUS = {
  GOLD_1: makeD2Gold(1),
  GOLD_2: (opts = {}) => { const g = makeD2Gold(2)(opts); return { append: g.append, entries: g.entries, verifyChain: g.verifyChain }; },
  GOLD_3: makeD2Gold(3),
  BASE: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const arr = [];
    return {
      append: (e) => {
        const entry = { seq: arr.length + 1, prevHash: genesisHash, ...e, payloadHash: sha256(String(e.payloadJson)), entryHash: sha256(String(e.eventId)) };
        arr.push(entry);
        return { ok: true, entry };
      },
      entries: () => arr,
      verifyChain: (c) => ({ valid: Array.isArray(c), length: Array.isArray(c) ? c.length : 0 }),
    };
  },
  M01_ENTRIES_RETURNS_DIRECT_MUTABLE_REFS: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const list = []; const seen = new Set();
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append(req) {
        const r = g.append(req);
        if (r.ok) { list.push(r.entry); seen.add(req.eventId); }
        return r.ok ? { ok: true, entry: { ...r.entry } } : r;
      },
      entries: () => list.slice(), // BUG: shallow array copy, objects are mutable!
      verifyChain: g.verifyChain,
    };
  },
  M02_APPEND_RETURNS_DIRECT_MUTABLE_REF: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const list = []; const seen = new Set();
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append(req) {
        const r = g.append(req);
        if (r.ok) { list.push(r.entry); seen.add(req.eventId); return { ok: true, entry: r.entry }; } // BUG: returns stored ref!
        return r;
      },
      entries: () => list.map((e) => ({ ...e })),
      verifyChain: g.verifyChain,
    };
  },
  M03_VERIFY_TRUSTS_STORED_PAYLOAD_HASH: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append: g.append,
      entries: g.entries,
      verifyChain(cand) {
        if (!Array.isArray(cand)) return { valid: false, brokenAtIndex: -1, reason: 'NA' };
        const localSeen = new Set();
        for (let i = 0; i < cand.length; i += 1) {
          const e = cand[i];
          if (!e || typeof e !== 'object' || e.seq !== i + 1) return { valid: false, brokenAtIndex: i, reason: 'SEQ' };
          if (e.prevHash !== (i === 0 ? genesisHash : cand[i - 1].entryHash)) return { valid: false, brokenAtIndex: i, reason: 'PREV' };
          if (typeof e.timestampMs !== 'number' || !Number.isFinite(e.timestampMs) || (i > 0 && e.timestampMs < cand[i - 1].timestampMs)) return { valid: false, brokenAtIndex: i, reason: 'TS' };
          if (!e.eventId || localSeen.has(e.eventId)) return { valid: false, brokenAtIndex: i, reason: 'DUP' };
          // BUG: uses e.payloadHash directly without recomputing sha256(e.payloadJson)!
          const eHash = sha256(`${e.seq}|${e.prevHash}|${e.eventId}|${e.actor}|${e.action}|${e.timestampMs}|${e.payloadHash}`);
          if (e.entryHash !== eHash) return { valid: false, brokenAtIndex: i, reason: 'HASH' };
          localSeen.add(e.eventId);
        }
        return { valid: true, length: cand.length };
      },
    };
  },
  M04_VERIFY_IGNORES_GENESIS_HASH: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append: g.append,
      entries: g.entries,
      verifyChain(cand) {
        if (!Array.isArray(cand)) return { valid: false, brokenAtIndex: -1, reason: 'NA' };
        if (cand.length === 0) return { valid: true, length: 0 };
        // BUG: accepts cand[0].prevHash as genesis!
        return makeD2Gold(1)({ genesisHash: cand[0]?.prevHash }).verifyChain(cand);
      },
    };
  },
  M05_VERIFY_ALLOWS_DUPLICATE_EVENT_ID: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append: g.append,
      entries: g.entries,
      verifyChain(cand) {
        if (!Array.isArray(cand)) return { valid: false, brokenAtIndex: -1, reason: 'NA' };
        for (let i = 0; i < cand.length; i += 1) {
          const e = cand[i];
          if (!e || typeof e !== 'object' || e.seq !== i + 1) return { valid: false, brokenAtIndex: i, reason: 'SEQ' };
          if (e.prevHash !== (i === 0 ? genesisHash : cand[i - 1].entryHash)) return { valid: false, brokenAtIndex: i, reason: 'PREV' };
          if (typeof e.timestampMs !== 'number' || !Number.isFinite(e.timestampMs) || (i > 0 && e.timestampMs < cand[i - 1].timestampMs)) return { valid: false, brokenAtIndex: i, reason: 'TS' };
          const pHash = sha256(e.payloadJson);
          if (e.payloadHash !== pHash || e.entryHash !== sha256(`${e.seq}|${e.prevHash}|${e.eventId}|${e.actor}|${e.action}|${e.timestampMs}|${pHash}`)) return { valid: false, brokenAtIndex: i, reason: 'HASH' };
        }
        return { valid: true, length: cand.length };
      },
    };
  },
  M06_VERIFY_ALLOWS_CLOCK_REGRESSION: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append: g.append,
      entries: g.entries,
      verifyChain(cand) {
        if (!Array.isArray(cand)) return { valid: false, brokenAtIndex: -1, reason: 'NA' };
        const localSeen = new Set();
        for (let i = 0; i < cand.length; i += 1) {
          const e = cand[i];
          if (!e || typeof e !== 'object' || e.seq !== i + 1) return { valid: false, brokenAtIndex: i, reason: 'SEQ' };
          if (e.prevHash !== (i === 0 ? genesisHash : cand[i - 1].entryHash)) return { valid: false, brokenAtIndex: i, reason: 'PREV' };
          if (typeof e.timestampMs !== 'number' || !Number.isFinite(e.timestampMs)) return { valid: false, brokenAtIndex: i, reason: 'TS' };
          if (!e.eventId || localSeen.has(e.eventId)) return { valid: false, brokenAtIndex: i, reason: 'DUP' };
          const pHash = sha256(e.payloadJson);
          if (e.payloadHash !== pHash || e.entryHash !== sha256(`${e.seq}|${e.prevHash}|${e.eventId}|${e.actor}|${e.action}|${e.timestampMs}|${pHash}`)) return { valid: false, brokenAtIndex: i, reason: 'HASH' };
          localSeen.add(e.eventId);
        }
        return { valid: true, length: cand.length };
      },
    };
  },
  M07_APPEND_REJECTS_EQUAL_TIMESTAMP: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const g = makeD2Gold(1)({ genesisHash });
    return {
      append(req) {
        const cur = g.entries();
        if (cur.length > 0 && req.timestampMs <= cur[cur.length - 1].timestampMs) return { ok: false, reason: 'CLOCK_REGRESSION' };
        return g.append(req);
      },
      entries: g.entries,
      verifyChain: g.verifyChain,
    };
  },
  M08_SHARED_MODULE_CHAIN_STORE: ({ genesisHash = '0'.repeat(64) } = {}) => {
    const seen = new Set();
    return {
      append({ eventId, actor, action, payloadJson, timestampMs }) {
        if (!eventId || !actor || !action || typeof payloadJson !== 'string' || typeof timestampMs !== 'number' || !Number.isFinite(timestampMs)) return { ok: false, reason: 'BAD' };
        if (seen.has(eventId) || d2Shared.some((x) => x.eventId === eventId)) return { ok: false, reason: 'DUPLICATE_EVENT' };
        if (d2Shared.length > 0 && timestampMs < d2Shared[d2Shared.length - 1].timestampMs) return { ok: false, reason: 'CLOCK_REGRESSION' };
        const seq = d2Shared.length + 1;
        const prevHash = seq === 1 ? genesisHash : d2Shared[d2Shared.length - 1].entryHash;
        const payloadHash = sha256(payloadJson);
        const entryHash = sha256(`${seq}|${prevHash}|${eventId}|${actor}|${action}|${timestampMs}|${payloadHash}`);
        const entry = { seq, prevHash, eventId, actor, action, payloadJson, timestampMs, payloadHash, entryHash };
        d2Shared.push(entry); seen.add(eventId);
        return { ok: true, entry: { ...entry } };
      },
      entries: () => d2Shared.map((e) => ({ ...e })),
      verifyChain: makeD2Gold(1)({ genesisHash }).verifyChain,
    };
  },
};

// ============================================================================
// D3_HIERARCHICAL_QUOTA_BUCKET — 3 GOLD + 1 BASE + 8 MUTANTS
// ============================================================================
const makeD3Gold = (useNestedMaps) => ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
  const tenants = new Map();
  const users = new Map();
  const getTenant = (tid, now) => {
    let b = tenants.get(tid);
    if (!b) { b = { tokens: tenantCapacity, lastMs: now }; tenants.set(tid, b); }
    const elapsed = Math.max(0, (now - b.lastMs) / 1000);
    b.tokens = Math.min(tenantCapacity, b.tokens + elapsed * tenantRefillPerSec);
    if (now > b.lastMs) b.lastMs = now;
    return b;
  };
  const getUser = (tid, uid, now) => {
    let b;
    if (useNestedMaps) {
      let tm = users.get(tid);
      if (!tm) { tm = new Map(); users.set(tid, tm); }
      b = tm.get(uid);
      if (!b) { b = { tokens: userCapacity, lastMs: now }; tm.set(uid, b); }
    } else {
      const key = JSON.stringify([tid, uid]);
      b = users.get(key);
      if (!b) { b = { tokens: userCapacity, lastMs: now }; users.set(key, b); }
    }
    const elapsed = Math.max(0, (now - b.lastMs) / 1000);
    b.tokens = Math.min(userCapacity, b.tokens + elapsed * userRefillPerSec);
    if (now > b.lastMs) b.lastMs = now;
    return b;
  };
  return {
    consume({ tenantId, userId, cost = 1 }) {
      if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
      const now = nowMs();
      const tb = getTenant(tenantId, now);
      const ub = getUser(tenantId, userId, now);
      if (ub.tokens < cost) {
        const retryAfterMs = Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000));
        return { allowed: false, reason: 'USER_QUOTA', retryAfterMs };
      }
      if (tb.tokens < cost) {
        const retryAfterMs = Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000));
        return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs };
      }
      ub.tokens -= cost;
      tb.tokens -= cost;
      return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
    },
  };
};

const d3SharedT = new Map();
const d3SharedU = new Map();
const D3_CORPUS = {
  GOLD_1: makeD3Gold(true),
  GOLD_2: makeD3Gold(false),
  GOLD_3: (cfg) => { const g = makeD3Gold(true)(cfg); return { consume: (r) => g.consume(r) }; },
  BASE: ({ tenantCapacity, userCapacity }) => {
    let t = tenantCapacity, u = userCapacity;
    return {
      consume: ({ cost = 1 }) => {
        if (u < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: 1000 };
        if (t < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: 1000 };
        u -= cost; t -= cost;
        return { allowed: true, userRemaining: u, tenantRemaining: t };
      },
    };
  },
  M01_NON_ATOMIC_TENANT_DENIAL_DRAINS_USER: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, cap, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens = Math.min(cap, b.tokens + e * rate); if (now > b.lastMs) b.lastMs = now; };
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!users.has(uk)) users.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = tenants.get(tenantId), ub = users.get(uk);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        ub.tokens -= cost; // BUG: debits user BEFORE checking tenant!
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M02_GLOBAL_USER_BUCKET_IGNORES_TENANT: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, cap, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens = Math.min(cap, b.tokens + e * rate); if (now > b.lastMs) b.lastMs = now; };
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        if (!users.has(userId)) users.set(userId, { tokens: userCapacity, lastMs: now }); // BUG: userId alone!
        const tb = tenants.get(tenantId), ub = users.get(userId);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M03_BACKWARD_CLOCK_DRAINS_TOKENS: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, cap, rate, now) => { const e = (now - b.lastMs) / 1000; b.tokens = Math.min(cap, b.tokens + e * rate); b.lastMs = now; }; // BUG: negative elapsed drains!
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!users.has(uk)) users.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = tenants.get(tenantId), ub = users.get(uk);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M04_REFILL_EXCEEDS_CAPACITY: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens += e * rate; if (now > b.lastMs) b.lastMs = now; }; // BUG: no cap!
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!users.has(uk)) users.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = tenants.get(tenantId), ub = users.get(uk);
        refill(tb, tenantRefillPerSec, now); refill(ub, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M05_CHECK_ORDER_TENANT_BEFORE_USER: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, cap, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens = Math.min(cap, b.tokens + e * rate); if (now > b.lastMs) b.lastMs = now; };
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!users.has(uk)) users.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = tenants.get(tenantId), ub = users.get(uk);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        // BUG: checks tenant BEFORE user!
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M06_ALLOWS_FLOAT_COST: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const tenants = new Map(); const users = new Map();
    const refill = (b, cap, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens = Math.min(cap, b.tokens + e * rate); if (now > b.lastMs) b.lastMs = now; };
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' }; // BUG: allows 0.5 / 1.5!
        const now = nowMs();
        if (!tenants.has(tenantId)) tenants.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!users.has(uk)) users.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = tenants.get(tenantId), ub = users.get(uk);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
  M07_RETRY_AFTER_UNDERESTIMATES_BY_HALF: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const g = makeD3Gold(true)({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs });
    return {
      consume(r) {
        const res = g.consume(r);
        if (!res.allowed && typeof res.retryAfterMs === 'number' && Number.isFinite(res.retryAfterMs)) {
          return { ...res, retryAfterMs: Math.max(1, Math.floor(res.retryAfterMs / 2)) };
        }
        return res;
      },
    };
  },
  M08_SHARED_MODULE_BUCKET_STORE: ({ tenantCapacity, tenantRefillPerSec, userCapacity, userRefillPerSec, nowMs }) => {
    const refill = (b, cap, rate, now) => { const e = Math.max(0, (now - b.lastMs) / 1000); b.tokens = Math.min(cap, b.tokens + e * rate); if (now > b.lastMs) b.lastMs = now; };
    return {
      consume({ tenantId, userId, cost = 1 }) {
        if (!Number.isSafeInteger(cost) || cost <= 0) return { allowed: false, reason: 'INVALID_COST' };
        const now = nowMs();
        if (!d3SharedT.has(tenantId)) d3SharedT.set(tenantId, { tokens: tenantCapacity, lastMs: now });
        const uk = JSON.stringify([tenantId, userId]);
        if (!d3SharedU.has(uk)) d3SharedU.set(uk, { tokens: userCapacity, lastMs: now });
        const tb = d3SharedT.get(tenantId), ub = d3SharedU.get(uk);
        refill(tb, tenantCapacity, tenantRefillPerSec, now); refill(ub, userCapacity, userRefillPerSec, now);
        if (ub.tokens < cost) return { allowed: false, reason: 'USER_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - ub.tokens) / userRefillPerSec) * 1000)) };
        if (tb.tokens < cost) return { allowed: false, reason: 'TENANT_QUOTA', retryAfterMs: Math.max(1, Math.ceil(((cost - tb.tokens) / tenantRefillPerSec) * 1000)) };
        ub.tokens -= cost; tb.tokens -= cost;
        return { allowed: true, userRemaining: ub.tokens, tenantRemaining: tb.tokens };
      },
    };
  },
};

const ALL = {
  D1_ESCROW_SPLITTER_SETTLEMENT: D1_CORPUS,
  D2_HASH_CHAIN_AUDIT_LOG: D2_CORPUS,
  D3_HIERARCHICAL_QUOTA_BUCKET: D3_CORPUS,
};

async function evalWorker(name, filePath) {
  const mod = await import(pathToFileURL(filePath).href);
  const suites = mod.RUNTIME_TEST_SUITES_S3 || mod.default;
  let total = 0, correct = 0, goldPass = 0, goldTotal = 0, baseCaught = 0, baseTotal = 0, mutCaught = 0, mutTotal = 0;
  const goldFails = [];
  const perTask = {};
  for (const [taskId, corpus] of Object.entries(ALL)) {
    perTask[taskId] = { correct: 0, total: 0, goldPass: 0, goldTotal: 0, missed: [] };
    for (const [key, implFn] of Object.entries(corpus)) {
      const isGold = key.startsWith('GOLD_');
      const isBase = key === 'BASE';
      total++; perTask[taskId].total++;
      if (isGold) { goldTotal++; perTask[taskId].goldTotal++; }
      else if (isBase) baseTotal++;
      else mutTotal++;
      let passed = false, err = null;
      try {
        await suites[taskId](implFn);
        passed = true;
      } catch (e) {
        err = (e?.message || String(e)).split('\n')[0].slice(0, 140);
      }
      const ok = isGold ? passed : !passed;
      if (ok) {
        correct++; perTask[taskId].correct++;
        if (isGold) { goldPass++; perTask[taskId].goldPass++; }
        else if (isBase) baseCaught++;
        else mutCaught++;
      } else if (isGold) {
        goldFails.push({ id: `${taskId}::${key}`, err });
        perTask[taskId].missed.push(key);
      } else {
        perTask[taskId].missed.push(key);
      }
    }
  }
  const fileSha256 = sha256(fs.readFileSync(filePath, 'utf8'));
  return {
    worker: name,
    fileSha256,
    failClosedPass: goldFails.length === 0,
    jvrScore: `${correct}/${total}`,
    jvrPct: Number(((correct / total) * 100).toFixed(1)),
    gold: `${goldPass}/${goldTotal}`,
    goldFails,
    base: `${baseCaught}/${baseTotal}`,
    mutants: `${mutCaught}/${mutTotal}`,
    perTask,
  };
}

// Child mode for isolated subprocess execution
const childIdx = process.argv.indexOf('--child');
if (childIdx !== -1) {
  const [name, filePath] = process.argv[childIdx + 1].split('=');
  const res = await evalWorker(name, filePath);
  process.stdout.write(JSON.stringify(res));
  process.exit(0);
}

// Parent mode
const workers = [];
let receiptPath = null;
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i] === '--worker' && process.argv[i + 1]) {
    workers.push(process.argv[++i]);
  } else if (process.argv[i] === '--receipt' && process.argv[i + 1]) {
    receiptPath = process.argv[++i];
  }
}

const results = workers.map((spec) => {
  const out = execFileSync(process.execPath, [__filename, '--child', spec], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  return JSON.parse(out);
}).sort((a, b) => {
  if (a.failClosedPass !== b.failClosedPass) return a.failClosedPass ? -1 : 1;
  return b.jvrPct - a.jvrPct;
});

const harnessSha256 = sha256(fs.readFileSync(__filename, 'utf8'));
const body = {
  schemaVersion: 'CARBON-S3-HARDCORE-36-V1',
  executedAtUtc: new Date().toISOString(),
  harnessSha256,
  corpusCounts: { total: 36, gold: 9, base: 3, mutants: 24, tasks: 3 },
  workers: results,
};
const receiptSha256 = sha256(JSON.stringify(body, null, 2) + '\n');
const fullReceipt = { ...body, receiptSha256 };
if (receiptPath) {
  fs.writeFileSync(receiptPath, JSON.stringify(fullReceipt, null, 2) + '\n', 'utf8');
}
console.log(JSON.stringify(fullReceipt, null, 2));
