import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `expected ~${b}, got ${a}`);
const pick = (m, k) => (typeof m === 'function' ? m : (m?.[k] ?? m?.default?.[k] ?? m?.default));

function assertFails(fn, code) {
  let res;
  try { res = fn(); } catch (err) {
    const msg = `${err?.code ?? ''} ${err?.reason ?? ''} ${err?.message ?? err}`;
    assert.ok(msg.includes(code), `expected error "${code}", got "${msg}"`);
    return;
  }
  assert.ok(res && (res.ok === false || res.success === false || res.error || res.reason || res.code), `expected failure "${code}"`);
  assert.ok(`${res.code ?? ''} ${res.reason ?? ''} ${res.error ?? ''}`.includes(code), `expected "${code}", got ${JSON.stringify(res)}`);
}

function checkConserved(s, initial) {
  assert.equal(s.remaining + s.releasedToSeller + s.platformFee + s.refundedToBuyer, initial);
  if (s.initialAmount !== undefined) assert.equal(s.initialAmount, initial);
}

function D1_ESCROW_SPLITTER_SETTLEMENT(mod) {
  let t = 1000;
  const esc = pick(mod, 'createEscrow')({ nowMs: () => t });
  const stateOf = (id) => { const x = esc.inspect(id); return x.state ?? x.status; };

  esc.open({ escrowId: 'e1', buyerId: 'b1', sellerId: 's1', amount: 1000, expiresAtMs: 5000 });
  assert.equal(stateOf('e1'), 'HELD');
  checkConserved(esc.inspect('e1'), 1000);

  esc.release({ escrowId: 'e1', idempotencyKey: 'k1', amount: 333 });
  let s = esc.inspect('e1');
  assert.equal(stateOf('e1'), 'HELD');
  assert.deepEqual([s.platformFee, s.releasedToSeller, s.remaining], [8, 325, 667]);
  checkConserved(s, 1000);

  assertFails(() => esc.release({ escrowId: 'e1', idempotencyKey: 'k1', amount: 100 }), 'DUPLICATE_KEY');
  t = 6000;
  assertFails(() => esc.release({ escrowId: 'e1', idempotencyKey: 'k2', amount: 100 }), 'EXPIRED');

  esc.refund({ escrowId: 'e1', idempotencyKey: 'r1', amount: 667 });
  s = esc.inspect('e1');
  assert.deepEqual([stateOf('e1'), s.remaining, s.refundedToBuyer], ['SETTLED', 0, 667]);
  checkConserved(s, 1000);

  esc.open({ escrowId: 'e2', buyerId: 'b1', sellerId: 's1', amount: 500, expiresAtMs: 10_000 });
  esc.refund({ escrowId: 'e2', idempotencyKey: 'rk1', amount: 100 });
  assertFails(() => esc.refund({ escrowId: 'e2', idempotencyKey: 'rk1', amount: 100 }), 'DUPLICATE_KEY');

  esc.dispute({ escrowId: 'e2' });
  assert.equal(stateOf('e2'), 'DISPUTED');
  assertFails(() => esc.release({ escrowId: 'e2', idempotencyKey: 'k3', amount: 100 }), 'DISPUTED');
  assertFails(() => esc.refund({ escrowId: 'e2', idempotencyKey: 'r2', amount: 100 }), 'DISPUTED');

  esc.resolveDispute({ escrowId: 'e2', winner: 'SELLER' });
  s = esc.inspect('e2');
  assert.deepEqual([stateOf('e2'), s.remaining, s.platformFee, s.releasedToSeller, s.refundedToBuyer], ['SETTLED', 0, 10, 390, 100]);
  checkConserved(s, 500);

  esc.open({ escrowId: 'e3', buyerId: 'b2', sellerId: 's2', amount: 200, expiresAtMs: 10_000 });
  esc.dispute({ escrowId: 'e3' });
  esc.resolveDispute({ escrowId: 'e3', winner: 'BUYER' });
  s = esc.inspect('e3');
  assert.deepEqual([stateOf('e3'), s.remaining, s.refundedToBuyer], ['SETTLED', 0, 200]);
  checkConserved(s, 200);
}

function D2_HASH_CHAIN_AUDIT_LOG(mod) {
  const genesis = '0'.repeat(64);
  const chain = pick(mod, 'createAuditChain')();

  chain.append({ eventId: 'ev-1', actor: 'alice', action: 'CREATE', payloadJson: '{"a":1}', timestampMs: 1000 });
  chain.append({ eventId: 'ev-2', actor: 'bob', action: 'UPDATE', payloadJson: '{"a":2}', timestampMs: 2000 });
  assertFails(() => chain.append({ eventId: 'ev-1', actor: 'bob', action: 'X', payloadJson: '{}', timestampMs: 3000 }), 'DUPLICATE_EVENT');
  assertFails(() => chain.append({ eventId: 'ev-3', actor: 'bob', action: 'X', payloadJson: '{}', timestampMs: 1500 }), 'CLOCK_REGRESSION');

  const list = chain.entries();
  const p1 = sha256('{"a":1}'), h1 = sha256(`1|${genesis}|ev-1|alice|CREATE|1000|${p1}`);
  const p2 = sha256('{"a":2}'), h2 = sha256(`2|${h1}|ev-2|bob|UPDATE|2000|${p2}`);
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].seq, list[0].prevHash, list[0].payloadHash, list[0].entryHash], [1, genesis, p1, h1]);
  assert.deepEqual([list[1].seq, list[1].prevHash, list[1].payloadHash, list[1].entryHash], [2, h1, p2, h2]);

  list[0].actor = 'mallory';
  list.push({});
  const fresh = chain.entries();
  assert.deepEqual([fresh.length, fresh[0].actor], [2, 'alice']);

  const ok = chain.verifyChain(fresh);
  assert.deepEqual([ok.valid, ok.length], [true, 2]);

  const tampered = chain.entries();
  tampered[1].actor = 'mallory';
  const bad = chain.verifyChain(tampered);
  assert.deepEqual([bad.valid, bad.brokenAtIndex], [false, 1]);
  assert.ok(typeof bad.reason === 'string' && bad.reason.length > 0);
}

function D3_HIERARCHICAL_QUOTA_BUCKET(mod) {
  let t = 10_000;
  const lim = pick(mod, 'createQuotaLimiter')({ tenantCapacity: 10, tenantRefillPerSec: 2, userCapacity: 5, userRefillPerSec: 1, nowMs: () => t });
  const ok = (r, u, ten) => { assert.equal(r.allowed, true); near(r.userRemaining, u); near(r.tenantRemaining, ten); };

  const inv = lim.consume({ tenantId: 't1', userId: 'u1', cost: 0 });
  assert.deepEqual([inv.allowed, inv.reason], [false, 'INVALID_COST']);

  ok(lim.consume({ tenantId: 't1', userId: 'u1' }), 4, 9);
  ok(lim.consume({ tenantId: 't1', userId: 'u1', cost: 4 }), 0, 5);

  const uq = lim.consume({ tenantId: 't1', userId: 'u1', cost: 1 });
  assert.deepEqual([uq.allowed, uq.reason], [false, 'USER_QUOTA']);
  assert.ok(uq.retryAfterMs > 0);

  ok(lim.consume({ tenantId: 't1', userId: 'u2', cost: 5 }), 0, 0);

  const tq = lim.consume({ tenantId: 't1', userId: 'u3', cost: 2 });
  assert.deepEqual([tq.allowed, tq.reason], [false, 'TENANT_QUOTA']);
  assert.ok(tq.retryAfterMs > 0);

  t += 1000;
  ok(lim.consume({ tenantId: 't1', userId: 'u3', cost: 2 }), 3, 0);

  t += 60_000;
  ok(lim.consume({ tenantId: 't1', userId: 'u1', cost: 1 }), 4, 9);
  ok(lim.consume({ tenantId: 't2', userId: 'u1', cost: 1 }), 4, 9);
}

export const RUNTIME_TEST_SUITES_S3 = { D1_ESCROW_SPLITTER_SETTLEMENT, D2_HASH_CHAIN_AUDIT_LOG, D3_HIERARCHICAL_QUOTA_BUCKET };
