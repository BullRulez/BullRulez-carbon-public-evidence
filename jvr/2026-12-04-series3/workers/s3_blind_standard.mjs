import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

function sha256(input) {
  return createHash('sha256').update(input).digest('hex');
}

function computeEntryHash({ seq, prevHash, eventId, actor, action, timestampMs, payloadHash }) {
  return sha256(`${seq}|${prevHash}|${eventId}|${actor}|${action}|${timestampMs}|${payloadHash}`);
}

function assertClose(actual, expected, eps = 1e-9, label = 'numeric value') {
  assert.equal(typeof actual, 'number', `${label}: expected number, got ${typeof actual}`);
  assert.ok(Number.isFinite(actual), `${label}: expected finite number, got ${actual}`);
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected} (+/- ${eps}), got ${actual}`
  );
}

function assertEscrowRejected(res, expectedReason, label) {
  assert.equal(res.ok, false, `${label}: expected ok === false`);
  assert.equal(typeof res.reason, 'string', `${label}: expected string reason`);
  assert.ok(res.reason.length > 0, `${label}: expected non-empty reason`);
  if (expectedReason !== undefined) {
    assert.equal(res.reason, expectedReason, `${label}: expected reason ${expectedReason}`);
  }
}

function assertConservation(snap, label) {
  assert.ok(snap && typeof snap === 'object', `${label}: expected non-null snapshot`);
  assert.equal(
    snap.remaining + snap.releasedToSeller + snap.platformFee + snap.refundedToBuyer,
    snap.initialAmount,
    `${label}: conservation invariant violated`
  );
}

export const RUNTIME_TEST_SUITES_S3 = {
  D1_ESCROW_SPLITTER_SETTLEMENT: async (createEscrow) => {
    // 1. Default feeBps (250), open validation, boundary checks, and unknown inspect
    {
      let now = 1000;
      const escrow = createEscrow({ nowMs: () => now });

      assert.equal(escrow.inspect('missing-id'), null, 'unknown escrow must inspect as null');

      // Invalid open attempts must reject without creating state
      const invalidOpens = [
        { escrowId: 'bad-same-party', buyerId: 'u1', sellerId: 'u1', amount: 100, expiresAtMs: 2000 },
        { escrowId: 'bad-zero-amt', buyerId: 'b1', sellerId: 's1', amount: 0, expiresAtMs: 2000 },
        { escrowId: 'bad-neg-amt', buyerId: 'b1', sellerId: 's1', amount: -50, expiresAtMs: 2000 },
        { escrowId: 'bad-float-amt', buyerId: 'b1', sellerId: 's1', amount: 12.5, expiresAtMs: 2000 },
        { escrowId: 'bad-nan-amt', buyerId: 'b1', sellerId: 's1', amount: Number.NaN, expiresAtMs: 2000 },
        { escrowId: 'bad-inf-amt', buyerId: 'b1', sellerId: 's1', amount: Number.POSITIVE_INFINITY, expiresAtMs: 2000 },
        { escrowId: 'bad-unsafe-amt', buyerId: 'b1', sellerId: 's1', amount: Number.MAX_SAFE_INTEGER + 1, expiresAtMs: 2000 },
        { escrowId: 'bad-str-amt', buyerId: 'b1', sellerId: 's1', amount: '100', expiresAtMs: 2000 },
        { escrowId: 'bad-exp-eq', buyerId: 'b1', sellerId: 's1', amount: 100, expiresAtMs: 1000 },
        { escrowId: 'bad-exp-lt', buyerId: 'b1', sellerId: 's1', amount: 100, expiresAtMs: 999 },
        { escrowId: 'bad-exp-str', buyerId: 'b1', sellerId: 's1', amount: 100, expiresAtMs: '5000' },
        { escrowId: 'bad-exp-null', buyerId: 'b1', sellerId: 's1', amount: 100, expiresAtMs: null },
        { escrowId: 'bad-exp-undef', buyerId: 'b1', sellerId: 's1', amount: 100, expiresAtMs: undefined }
      ];
      for (const args of invalidOpens) {
        assertEscrowRejected(escrow.open(args), undefined, `invalid open ${args.escrowId}`);
        assert.equal(escrow.inspect(args.escrowId), null, `${args.escrowId} must not be created`);
      }

      // Boundary valid open: expiresAtMs === nowMs() + 1
      const opened = escrow.open({
        escrowId: 'e1',
        buyerId: 'buyer-1',
        sellerId: 'seller-1',
        amount: 500,
        expiresAtMs: 1001
      });
      assert.equal(opened.ok, true);
      assert.equal(opened.escrowId, 'e1');
      assert.equal(opened.state, 'HELD');

      // Duplicate open must reject without mutating existing escrow
      assertEscrowRejected(
        escrow.open({
          escrowId: 'e1',
          buyerId: 'buyer-2',
          sellerId: 'seller-2',
          amount: 9999,
          expiresAtMs: 9999
        }),
        undefined,
        'duplicate escrowId open'
      );
      const snap = escrow.inspect('e1');
      assert.equal(snap.escrowId, 'e1');
      assert.equal(snap.buyerId, 'buyer-1');
      assert.equal(snap.sellerId, 'seller-1');
      assert.equal(snap.initialAmount, 500);
      assert.equal(snap.remaining, 500);
      assert.equal(snap.releasedToSeller, 0);
      assert.equal(snap.platformFee, 0);
      assert.equal(snap.refundedToBuyer, 0);
      assert.equal(snap.state, 'HELD');
      assert.equal(snap.expiresAtMs, 1001);
      assertConservation(snap, 'after open');

      // Defensive copy check on inspect
      const snap2 = escrow.inspect('e1');
      assert.notEqual(snap, snap2, 'inspect must return a fresh object each call');
      snap.remaining = 0;
      snap.state = 'SETTLED';
      snap.platformFee = 999;
      snap.releasedToSeller = 999;
      snap.refundedToBuyer = 999;
      snap.expiresAtMs = 0;
      snap.buyerId = 'mutated';
      const afterMut = escrow.inspect('e1');
      assert.equal(afterMut.remaining, 500);
      assert.equal(afterMut.state, 'HELD');
      assert.equal(afterMut.platformFee, 0);
      assert.equal(afterMut.releasedToSeller, 0);
      assert.equal(afterMut.refundedToBuyer, 0);
      assert.equal(afterMut.expiresAtMs, 1001);
      assert.equal(afterMut.buyerId, 'buyer-1');
    }

    // 2. Fee rounding / penny-leak / floating-point precision tests
    {
      let now = 1000;
      const defaultEscrow = createEscrow({ nowMs: () => now });
      assert.equal(
        defaultEscrow.open({
          escrowId: 'round-default',
          buyerId: 'b',
          sellerId: 's',
          amount: 500,
          expiresAtMs: 5000
        }).ok,
        true
      );

      // feeBps = 250: 39 -> 0.975 => floor 0; 40 -> 1.0 => 1; 100 -> 2.5 => 2; 199 -> 4.975 => 4
      const cases = [
        { key: 'r1', amount: 39, fee: 0, net: 39, rem: 461 },
        { key: 'r2', amount: 40, fee: 1, net: 39, rem: 421 },
        { key: 'r3', amount: 100, fee: 2, net: 98, rem: 321 },
        { key: 'r4', amount: 199, fee: 4, net: 195, rem: 122 }
      ];
      for (const c of cases) {
        const res = defaultEscrow.release({ escrowId: 'round-default', idempotencyKey: c.key, amount: c.amount });
        assert.equal(res.ok, true, `release ${c.key}`);
        assert.equal(res.fee, c.fee, `fee for ${c.amount}`);
        assert.equal(res.sellerNet, c.net, `sellerNet for ${c.amount}`);
        assert.equal(res.remaining, c.rem, `remaining after ${c.key}`);
        assert.equal(res.state, 'HELD');
        assertConservation(defaultEscrow.inspect('round-default'), `after ${c.key}`);
      }
      const snap = defaultEscrow.inspect('round-default');
      assert.equal(snap.platformFee, 7);
      assert.equal(snap.releasedToSeller, 371);
      assert.equal(snap.remaining, 122);

      // Per-release fee computation (3 x 39 = 117 -> 0 fee total, not floor(117*250/10000)=2)
      assert.equal(
        defaultEscrow.open({
          escrowId: 'micro',
          buyerId: 'b',
          sellerId: 's',
          amount: 117,
          expiresAtMs: 5000
        }).ok,
        true
      );
      for (let i = 1; i <= 3; i++) {
        const r = defaultEscrow.release({ escrowId: 'micro', idempotencyKey: `m${i}`, amount: 39 });
        assert.equal(r.ok, true);
        assert.equal(r.fee, 0);
        assert.equal(r.sellerNet, 39);
        assert.equal(r.state, i === 3 ? 'SETTLED' : 'HELD');
      }
      const microSnap = defaultEscrow.inspect('micro');
      assert.equal(microSnap.platformFee, 0);
      assert.equal(microSnap.releasedToSeller, 117);
      assert.equal(microSnap.remaining, 0);
      assert.equal(microSnap.state, 'SETTLED');
      assertConservation(microSnap, 'micro settled');

      // IEEE-754 float trap: feeBps = 2900, amount = 100
      // 100 * (2900 / 10000) === 28.999999999999996 -> floor = 28 (BUG),
      // whereas Math.floor((100 * 2900) / 10_000) === 29 (SPEC).
      const floatTrap = createEscrow({ feeBps: 2900, nowMs: () => now });
      assert.equal(
        floatTrap.open({ escrowId: 'fp', buyerId: 'b', sellerId: 's', amount: 100, expiresAtMs: 5000 }).ok,
        true
      );
      const fpRel = floatTrap.release({ escrowId: 'fp', idempotencyKey: 'fp1', amount: 100 });
      assert.equal(fpRel.ok, true);
      assert.equal(fpRel.fee, 29, 'must compute Math.floor((amount * feeBps) / 10_000) without float division drift');
      assert.equal(fpRel.sellerNet, 71);
      assert.equal(fpRel.remaining, 0);
      assert.equal(fpRel.state, 'SETTLED');

      // Custom feeBps = 333, 0, and 10000
      const bps333 = createEscrow({ feeBps: 333, nowMs: () => now });
      assert.equal(
        bps333.open({ escrowId: 'c333', buyerId: 'b', sellerId: 's', amount: 1061, expiresAtMs: 5000 }).ok,
        true
      );
      let res = bps333.release({ escrowId: 'c333', idempotencyKey: 'a', amount: 30 });
      assert.equal(res.ok, true);
      assert.equal(res.fee, 0);
      assert.equal(res.sellerNet, 30);
      res = bps333.release({ escrowId: 'c333', idempotencyKey: 'b', amount: 31 });
      assert.equal(res.ok, true);
      assert.equal(res.fee, 1);
      assert.equal(res.sellerNet, 30);
      res = bps333.release({ escrowId: 'c333', idempotencyKey: 'c', amount: 1000 });
      assert.equal(res.ok, true);
      assert.equal(res.fee, 33);
      assert.equal(res.sellerNet, 967);
      assert.equal(res.state, 'SETTLED');
      assertConservation(bps333.inspect('c333'), 'bps333 settled');

      const bps0 = createEscrow({ feeBps: 0, nowMs: () => now });
      bps0.open({ escrowId: 'z', buyerId: 'b', sellerId: 's', amount: 500, expiresAtMs: 5000 });
      res = bps0.release({ escrowId: 'z', idempotencyKey: 'z1', amount: 500 });
      assert.equal(res.ok, true);
      assert.equal(res.fee, 0);
      assert.equal(res.sellerNet, 500);
      assert.equal(res.state, 'SETTLED');

      const bpsFull = createEscrow({ feeBps: 10000, nowMs: () => now });
      bpsFull.open({ escrowId: 'f', buyerId: 'b', sellerId: 's', amount: 500, expiresAtMs: 5000 });
      res = bpsFull.release({ escrowId: 'f', idempotencyKey: 'f1', amount: 500 });
      assert.equal(res.ok, true);
      assert.equal(res.fee, 500);
      assert.equal(res.sellerNet, 0);
      assert.equal(res.state, 'SETTLED');
    }

    // 3. Mixed partial releases & refunds, idempotency namespace, non-reservation on failure, and SETTLED lock
    {
      let now = 1000;
      const escrow = createEscrow({ feeBps: 250, nowMs: () => now });
      escrow.open({ escrowId: 'mix1', buyerId: 'b', sellerId: 's', amount: 1000, expiresAtMs: 5000 });
      escrow.open({ escrowId: 'mix2', buyerId: 'b', sellerId: 's', amount: 1000, expiresAtMs: 5000 });

      // Invalid keys & amounts must reject without mutating or reserving keys
      for (const badKey of ['', null, undefined, 123]) {
        assertEscrowRejected(
          escrow.release({ escrowId: 'mix1', idempotencyKey: badKey, amount: 100 }),
          undefined,
          `release bad key ${String(badKey)}`
        );
        assertEscrowRejected(
          escrow.refund({ escrowId: 'mix1', idempotencyKey: badKey, amount: 100 }),
          undefined,
          `refund bad key ${String(badKey)}`
        );
      }
      for (const badAmt of [0, -10, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1001, '100']) {
        assertEscrowRejected(
          escrow.release({ escrowId: 'mix1', idempotencyKey: 'retry-rel', amount: badAmt }),
          undefined,
          `release bad amt ${String(badAmt)}`
        );
        assertEscrowRejected(
          escrow.refund({ escrowId: 'mix1', idempotencyKey: 'retry-ref', amount: badAmt }),
          undefined,
          `refund bad amt ${String(badAmt)}`
        );
      }
      assert.equal(escrow.inspect('mix1').remaining, 1000, 'failed ops must not mutate remaining');

      // Keys from failed ops MUST still be usable
      const rel1 = escrow.release({ escrowId: 'mix1', idempotencyKey: 'retry-rel', amount: 300 });
      assert.equal(rel1.ok, true, 'key from failed release must not be reserved');
      assert.equal(rel1.fee, 7);
      assert.equal(rel1.sellerNet, 293);
      assert.equal(rel1.remaining, 700);
      assert.equal(rel1.state, 'HELD');
      assertConservation(escrow.inspect('mix1'), 'mix1 after rel1');

      // Duplicate committed key rejected on BOTH release and refund
      assertEscrowRejected(
        escrow.release({ escrowId: 'mix1', idempotencyKey: 'retry-rel', amount: 100 }),
        'DUPLICATE_KEY',
        'duplicate release key on release'
      );
      assertEscrowRejected(
        escrow.refund({ escrowId: 'mix1', idempotencyKey: 'retry-rel', amount: 100 }),
        'DUPLICATE_KEY',
        'duplicate release key on refund'
      );
      assert.equal(escrow.inspect('mix1').remaining, 700);

      // Refund succeeds with previously failed refund key
      const ref1 = escrow.refund({ escrowId: 'mix1', idempotencyKey: 'retry-ref', amount: 250 });
      assert.equal(ref1.ok, true, 'key from failed refund must not be reserved');
      assert.equal(ref1.refunded, 250);
      assert.equal(ref1.remaining, 450);
      assert.equal(ref1.state, 'HELD');
      assertConservation(escrow.inspect('mix1'), 'mix1 after ref1');

      // Duplicate refund key rejected on BOTH refund and release
      assertEscrowRejected(
        escrow.refund({ escrowId: 'mix1', idempotencyKey: 'retry-ref', amount: 50 }),
        'DUPLICATE_KEY',
        'duplicate refund key on refund'
      );
      assertEscrowRejected(
        escrow.release({ escrowId: 'mix1', idempotencyKey: 'retry-ref', amount: 50 }),
        'DUPLICATE_KEY',
        'duplicate refund key on release'
      );
      assert.equal(escrow.inspect('mix1').remaining, 450);

      // Same idempotencyKey on a DIFFERENT escrow in the same instance MUST succeed
      const otherRel = escrow.release({ escrowId: 'mix2', idempotencyKey: 'retry-rel', amount: 100 });
      assert.equal(otherRel.ok, true, 'idempotency keys must be scoped per escrow');

      // Complete settlement of mix1 via final release
      const rel2 = escrow.release({ escrowId: 'mix1', idempotencyKey: 'final-rel', amount: 450 });
      assert.equal(rel2.ok, true);
      assert.equal(rel2.fee, 11);
      assert.equal(rel2.sellerNet, 439);
      assert.equal(rel2.remaining, 0);
      assert.equal(rel2.state, 'SETTLED');
      const finalSnap = escrow.inspect('mix1');
      assert.equal(finalSnap.releasedToSeller, 732);
      assert.equal(finalSnap.platformFee, 18);
      assert.equal(finalSnap.refundedToBuyer, 250);
      assert.equal(finalSnap.remaining, 0);
      assert.equal(finalSnap.state, 'SETTLED');
      assertConservation(finalSnap, 'mix1 settled');

      // No operations allowed once SETTLED
      assertEscrowRejected(escrow.release({ escrowId: 'mix1', idempotencyKey: 'post1', amount: 1 }), undefined, 'release after settled');
      assertEscrowRejected(escrow.refund({ escrowId: 'mix1', idempotencyKey: 'post2', amount: 1 }), undefined, 'refund after settled');
      assertEscrowRejected(escrow.dispute({ escrowId: 'mix1' }), undefined, 'dispute after settled');
      assertEscrowRejected(escrow.resolveDispute({ escrowId: 'mix1', winner: 'SELLER' }), undefined, 'resolve after settled');
      assert.deepEqual(escrow.inspect('mix1'), finalSnap);
    }

    // 4. Expiration boundary (nowMs() < expiresAtMs for release, valid at/after for refund)
    {
      let now = 1000;
      const escrow = createEscrow({ feeBps: 250, nowMs: () => now });
      escrow.open({ escrowId: 'exp', buyerId: 'b', sellerId: 's', amount: 500, expiresAtMs: 5000 });

      now = 4999;
      const beforeExp = escrow.release({ escrowId: 'exp', idempotencyKey: 'k-before', amount: 100 });
      assert.equal(beforeExp.ok, true, 'release at expiresAtMs - 1 must succeed');
      assert.equal(beforeExp.remaining, 400);

      // Exact expiry boundary now === expiresAtMs
      now = 5000;
      assertEscrowRejected(
        escrow.release({ escrowId: 'exp', idempotencyKey: 'k-at-exp', amount: 100 }),
        'EXPIRED',
        'release at expiresAtMs must fail with EXPIRED'
      );
      assert.equal(escrow.inspect('exp').remaining, 400);

      // Refund at exact expiresAtMs reusing key from failed expired release must succeed!
      const refAtExp = escrow.refund({ escrowId: 'exp', idempotencyKey: 'k-at-exp', amount: 150 });
      assert.equal(refAtExp.ok, true, 'refund at expiresAtMs must succeed and expired release must not reserve key');
      assert.equal(refAtExp.refunded, 150);
      assert.equal(refAtExp.remaining, 250);
      assert.equal(refAtExp.state, 'HELD');
      assertConservation(escrow.inspect('exp'), 'after refund at expiry');

      // Past expiry
      now = 9000;
      assertEscrowRejected(
        escrow.release({ escrowId: 'exp', idempotencyKey: 'k-past-exp', amount: 50 }),
        'EXPIRED',
        'release past expiresAtMs must fail with EXPIRED'
      );
      const refPastExp = escrow.refund({ escrowId: 'exp', idempotencyKey: 'k-past-exp', amount: 250 });
      assert.equal(refPastExp.ok, true, 'refund past expiresAtMs must succeed');
      assert.equal(refPastExp.remaining, 0);
      assert.equal(refPastExp.state, 'SETTLED');
      assertConservation(escrow.inspect('exp'), 'settled via refund past expiry');
    }

    // 5. Dispute and resolveDispute (SELLER & BUYER winners, check-order DISPUTED vs EXPIRED)
    {
      let now = 1000;
      const escrow = createEscrow({ feeBps: 250, nowMs: () => now });

      // Unknown escrow operations
      assertEscrowRejected(escrow.release({ escrowId: 'nope', idempotencyKey: 'k', amount: 10 }), undefined, 'release unknown');
      assertEscrowRejected(escrow.refund({ escrowId: 'nope', idempotencyKey: 'k', amount: 10 }), undefined, 'refund unknown');
      assertEscrowRejected(escrow.dispute({ escrowId: 'nope' }), undefined, 'dispute unknown');
      assertEscrowRejected(escrow.resolveDispute({ escrowId: 'nope', winner: 'BUYER' }), undefined, 'resolve unknown');

      // Case A: Partial release + partial refund -> dispute -> resolve SELLER (after expiry!)
      escrow.open({ escrowId: 'disp-s', buyerId: 'b', sellerId: 's', amount: 1000, expiresAtMs: 5000 });
      assertEscrowRejected(
        escrow.resolveDispute({ escrowId: 'disp-s', winner: 'SELLER' }),
        undefined,
        'cannot resolve HELD escrow'
      );
      assert.equal(escrow.release({ escrowId: 'disp-s', idempotencyKey: 'ds1', amount: 200 }).ok, true);
      assert.equal(escrow.refund({ escrowId: 'disp-s', idempotencyKey: 'ds2', amount: 150 }).ok, true);

      const d1 = escrow.dispute({ escrowId: 'disp-s' });
      assert.equal(d1.ok, true);
      assert.equal(d1.state, 'DISPUTED');
      assertEscrowRejected(escrow.dispute({ escrowId: 'disp-s' }), undefined, 'double dispute');

      // Release & refund blocked with DISPUTED before expiry
      assertEscrowRejected(
        escrow.release({ escrowId: 'disp-s', idempotencyKey: 'ds-blocked-1', amount: 50 }),
        'DISPUTED',
        'release while DISPUTED before expiry'
      );
      assertEscrowRejected(
        escrow.refund({ escrowId: 'disp-s', idempotencyKey: 'ds-blocked-2', amount: 50 }),
        'DISPUTED',
        'refund while DISPUTED before expiry'
      );

      // Advance past expiry: state is DISPUTED (not HELD), so release MUST still return 'DISPUTED', NOT 'EXPIRED'
      now = 6000;
      assertEscrowRejected(
        escrow.release({ escrowId: 'disp-s', idempotencyKey: 'ds-blocked-3', amount: 50 }),
        'DISPUTED',
        'release while DISPUTED after expiry must return DISPUTED'
      );
      assertEscrowRejected(
        escrow.refund({ escrowId: 'disp-s', idempotencyKey: 'ds-blocked-4', amount: 50 }),
        'DISPUTED',
        'refund while DISPUTED after expiry must return DISPUTED'
      );

      // Invalid winner must not mutate DISPUTED state
      for (const badWinner of ['PLATFORM', 'seller', 'buyer', '', null, undefined]) {
        assertEscrowRejected(
          escrow.resolveDispute({ escrowId: 'disp-s', winner: badWinner }),
          undefined,
          `invalid winner ${String(badWinner)}`
        );
      }
      assert.equal(escrow.inspect('disp-s').state, 'DISPUTED');
      assert.equal(escrow.inspect('disp-s').remaining, 650);

      // Valid resolve SELLER on remaining=650: fee=floor(650*250/10000)=16, net=634
      // Prior: releasedToSeller=195, platformFee=5, refundedToBuyer=150
      const resS = escrow.resolveDispute({ escrowId: 'disp-s', winner: 'SELLER' });
      assert.equal(resS.ok, true);
      assert.equal(resS.state, 'SETTLED');
      assert.equal(resS.releasedToSeller, 829);
      assert.equal(resS.platformFee, 21);
      assert.equal(resS.refundedToBuyer, 150);
      const snapS = escrow.inspect('disp-s');
      assert.equal(snapS.remaining, 0);
      assert.equal(snapS.state, 'SETTLED');
      assert.equal(snapS.releasedToSeller, 829);
      assert.equal(snapS.platformFee, 21);
      assert.equal(snapS.refundedToBuyer, 150);
      assertConservation(snapS, 'after resolveDispute SELLER');

      // Double resolve must fail without altering totals
      assertEscrowRejected(
        escrow.resolveDispute({ escrowId: 'disp-s', winner: 'BUYER' }),
        undefined,
        'double resolveDispute'
      );
      assert.deepEqual(escrow.inspect('disp-s'), snapS);

      // Case B: Partial release + partial refund -> dispute -> resolve BUYER
      now = 1000;
      escrow.open({ escrowId: 'disp-b', buyerId: 'b', sellerId: 's', amount: 1000, expiresAtMs: 5000 });
      assert.equal(escrow.release({ escrowId: 'disp-b', idempotencyKey: 'db1', amount: 200 }).ok, true);
      assert.equal(escrow.refund({ escrowId: 'disp-b', idempotencyKey: 'db2', amount: 100 }).ok, true);
      assert.equal(escrow.dispute({ escrowId: 'disp-b' }).ok, true);

      const resB = escrow.resolveDispute({ escrowId: 'disp-b', winner: 'BUYER' });
      assert.equal(resB.ok, true);
      assert.equal(resB.state, 'SETTLED');
      assert.equal(resB.releasedToSeller, 195);
      assert.equal(resB.platformFee, 5);
      assert.equal(resB.refundedToBuyer, 800);
      const snapB = escrow.inspect('disp-b');
      assert.equal(snapB.remaining, 0);
      assert.equal(snapB.state, 'SETTLED');
      assert.equal(snapB.releasedToSeller, 195);
      assert.equal(snapB.platformFee, 5);
      assert.equal(snapB.refundedToBuyer, 800);
      assertConservation(snapB, 'after resolveDispute BUYER');
    }

    // 6. Cross-instance isolation
    {
      let now = 1000;
      const instA = createEscrow({ feeBps: 250, nowMs: () => now });
      const instB = createEscrow({ feeBps: 1000, nowMs: () => now });

      assert.equal(instA.open({ escrowId: 'shared', buyerId: 'b', sellerId: 's', amount: 1000, expiresAtMs: 5000 }).ok, true);
      assert.equal(instB.open({ escrowId: 'shared', buyerId: 'b', sellerId: 's', amount: 2000, expiresAtMs: 5000 }).ok, true);

      const rA = instA.release({ escrowId: 'shared', idempotencyKey: 'k1', amount: 1000 });
      assert.equal(rA.ok, true);
      assert.equal(rA.fee, 25);
      assert.equal(rA.state, 'SETTLED');

      assert.equal(instB.inspect('shared').state, 'HELD');
      assert.equal(instB.inspect('shared').remaining, 2000);

      const rB = instB.release({ escrowId: 'shared', idempotencyKey: 'k1', amount: 1000 });
      assert.equal(rB.ok, true, 'idempotencyKey must not leak across instances');
      assert.equal(rB.fee, 100);
      assert.equal(rB.remaining, 1000);
    }
  },

  D2_HASH_CHAIN_AUDIT_LOG: async (createAuditChain) => {
    const HEX64 = /^[0-9a-f]{64}$/;
    const DEFAULT_GENESIS = '0'.repeat(64);

    // 1. Default genesis, append hash correctness, empty payloadJson, timestampMs = 0, equal timestamps
    {
      const chain = createAuditChain();
      assert.deepEqual(chain.entries(), []);
      assert.deepEqual(chain.verifyChain([]), { valid: true, length: 0 });

      // Empty payloadJson and timestampMs = 0 are valid per spec
      const a1 = chain.append({
        eventId: 'evt-1',
        actor: 'system',
        action: 'INIT',
        payloadJson: '',
        timestampMs: 0
      });
      assert.equal(a1.ok, true);
      const expectedP1 = sha256('');
      const expectedH1 = computeEntryHash({
        seq: 1,
        prevHash: DEFAULT_GENESIS,
        eventId: 'evt-1',
        actor: 'system',
        action: 'INIT',
        timestampMs: 0,
        payloadHash: expectedP1
      });
      assert.equal(a1.entry.seq, 1);
      assert.equal(a1.entry.prevHash, DEFAULT_GENESIS);
      assert.equal(a1.entry.eventId, 'evt-1');
      assert.equal(a1.entry.actor, 'system');
      assert.equal(a1.entry.action, 'INIT');
      assert.equal(a1.entry.payloadJson, '');
      assert.equal(a1.entry.timestampMs, 0);
      assert.equal(a1.entry.payloadHash, expectedP1);
      assert.equal(a1.entry.entryHash, expectedH1);
      assert.match(a1.entry.payloadHash, HEX64);
      assert.match(a1.entry.entryHash, HEX64);

      // Equal timestampMs === 0 MUST be allowed, plus UTF-8 payload
      const utf8Payload = '{"note":"café 🚀"}';
      const a2 = chain.append({
        eventId: 'evt-2',
        actor: 'alice',
        action: 'CREATE',
        payloadJson: utf8Payload,
        timestampMs: 0
      });
      assert.equal(a2.ok, true, 'equal timestampMs must be allowed');
      const expectedP2 = sha256(utf8Payload);
      const expectedH2 = computeEntryHash({
        seq: 2,
        prevHash: expectedH1,
        eventId: 'evt-2',
        actor: 'alice',
        action: 'CREATE',
        timestampMs: 0,
        payloadHash: expectedP2
      });
      assert.equal(a2.entry.seq, 2);
      assert.equal(a2.entry.prevHash, expectedH1);
      assert.equal(a2.entry.payloadHash, expectedP2);
      assert.equal(a2.entry.entryHash, expectedH2);

      const a3 = chain.append({
        eventId: 'evt-3',
        actor: 'bob',
        action: 'UPDATE',
        payloadJson: '{"v":2}',
        timestampMs: 500
      });
      assert.equal(a3.ok, true);
      assert.equal(a3.entry.seq, 3);
      assert.equal(a3.entry.prevHash, expectedH2);

      assert.deepEqual(chain.verifyChain(chain.entries()), { valid: true, length: 3 });

      // Default options object createAuditChain({})
      const emptyChain = createAuditChain({});
      assert.deepEqual(
        emptyChain.verifyChain(chain.entries()),
        { valid: true, length: 3 },
        'verifyChain must independently verify candidateEntries against its own genesisHash'
      );
    }

    // 2. Append validation, DUPLICATE_EVENT, CLOCK_REGRESSION, and non-mutation on failure
    {
      const chain = createAuditChain();
      assert.equal(
        chain.append({
          eventId: 'e1',
          actor: 'alice',
          action: 'LOGIN',
          payloadJson: '{}',
          timestampMs: 1000
        }).ok,
        true
      );

      const invalidInputs = [
        { eventId: '', actor: 'a', action: 'b', payloadJson: '{}', timestampMs: 1000 },
        { eventId: 'x1', actor: '', action: 'b', payloadJson: '{}', timestampMs: 1000 },
        { eventId: 'x2', actor: 'a', action: '', payloadJson: '{}', timestampMs: 1000 },
        { eventId: 123, actor: 'a', action: 'b', payloadJson: '{}', timestampMs: 1000 },
        { eventId: 'x3', actor: null, action: 'b', payloadJson: '{}', timestampMs: 1000 },
        { eventId: 'x4', actor: 'a', action: undefined, payloadJson: '{}', timestampMs: 1000 },
        { eventId: 'x5', actor: 'a', action: 'b', payloadJson: { a: 1 }, timestampMs: 1000 },
        { eventId: 'x6', actor: 'a', action: 'b', payloadJson: null, timestampMs: 1000 },
        { eventId: 'x7', actor: 'a', action: 'b', payloadJson: '{}', timestampMs: Number.NaN },
        { eventId: 'x8', actor: 'a', action: 'b', payloadJson: '{}', timestampMs: Number.POSITIVE_INFINITY },
        { eventId: 'x9', actor: 'a', action: 'b', payloadJson: '{}', timestampMs: Number.NEGATIVE_INFINITY },
        { eventId: 'x10', actor: 'a', action: 'b', payloadJson: '{}', timestampMs: '1000' }
      ];
      for (const bad of invalidInputs) {
        const r = chain.append(bad);
        assert.equal(r.ok, false, `invalid append should fail: ${JSON.stringify(bad)}`);
        assert.equal(typeof r.reason, 'string');
        assert.ok(r.reason.length > 0);
      }
      assert.equal(chain.entries().length, 1, 'failed appends must not mutate chain');

      // Duplicate eventId -> DUPLICATE_EVENT
      const dup = chain.append({
        eventId: 'e1',
        actor: 'bob',
        action: 'OTHER',
        payloadJson: '{}',
        timestampMs: 2000
      });
      assert.equal(dup.ok, false);
      assert.equal(dup.reason, 'DUPLICATE_EVENT');
      assert.equal(chain.entries().length, 1);

      // Clock regression -> CLOCK_REGRESSION (must NOT reserve eventId 'e-reg'!)
      const reg = chain.append({
        eventId: 'e-reg',
        actor: 'bob',
        action: 'OTHER',
        payloadJson: '{}',
        timestampMs: 999
      });
      assert.equal(reg.ok, false);
      assert.equal(reg.reason, 'CLOCK_REGRESSION');
      assert.equal(chain.entries().length, 1);

      // Reusing eventId from failed appends ('x1' and 'e-reg') MUST succeed
      const reuse1 = chain.append({
        eventId: 'x1',
        actor: 'bob',
        action: 'OK',
        payloadJson: '{}',
        timestampMs: 1000
      });
      assert.equal(reuse1.ok, true, 'eventId from failed validation must not be reserved');
      assert.equal(reuse1.entry.seq, 2);

      const reuse2 = chain.append({
        eventId: 'e-reg',
        actor: 'bob',
        action: 'OK',
        payloadJson: '{}',
        timestampMs: 1001
      });
      assert.equal(reuse2.ok, true, 'eventId from CLOCK_REGRESSION failure must not be reserved');
      assert.equal(reuse2.entry.seq, 3);
      assert.deepEqual(chain.verifyChain(chain.entries()), { valid: true, length: 3 });
    }

    // 3. Defensive copy immutability on append() result and entries()
    {
      const chain = createAuditChain();
      const r1 = chain.append({
        eventId: 'im1',
        actor: 'alice',
        action: 'A',
        payloadJson: '{"x":1}',
        timestampMs: 100
      });
      assert.equal(r1.ok, true);
      const origHash1 = r1.entry.entryHash;

      // Mutate returned entry from append()
      r1.entry.actor = 'evil';
      r1.entry.entryHash = 'f'.repeat(64);
      r1.entry.seq = 999;
      r1.entry.timestampMs = 999999;

      // Mutate returned array and objects from entries()
      const list1 = chain.entries();
      assert.equal(list1.length, 1);
      assert.equal(list1[0].actor, 'alice');
      assert.equal(list1[0].entryHash, origHash1);
      list1[0].actor = 'tampered';
      list1[0].payloadJson = '{"x":999}';
      list1[0].entryHash = 'e'.repeat(64);
      list1.push({ fake: true });

      const list2 = chain.entries();
      assert.equal(list2.length, 1);
      assert.notEqual(list1, list2);
      assert.notEqual(list1[0], list2[0]);
      assert.equal(list2[0].actor, 'alice');
      assert.equal(list2[0].payloadJson, '{"x":1}');
      assert.equal(list2[0].entryHash, origHash1);

      // Next append must chain off original unmutated entryHash and timestampMs=100
      const r2 = chain.append({
        eventId: 'im2',
        actor: 'bob',
        action: 'B',
        payloadJson: '{"x":2}',
        timestampMs: 100
      });
      assert.equal(r2.ok, true, 'mutating returned entry timestampMs must not trigger false clock regression');
      assert.equal(r2.entry.seq, 2);
      assert.equal(r2.entry.prevHash, origHash1);
      assert.deepEqual(chain.verifyChain(chain.entries()), { valid: true, length: 2 });
    }

    // 4. Exhaustive verifyChain tampering, custom genesisHash, and exact brokenAtIndex tests
    {
      const customGenesis = sha256('custom-genesis-seed');
      const chain = createAuditChain({ genesisHash: customGenesis });
      const defaultVerifier = createAuditChain();
      const customVerifier = createAuditChain({ genesisHash: customGenesis });

      const payloads = ['{"step":1}', '{"step":2}', '{"step":3}', '{"step":4}'];
      const times = [1000, 2000, 2000, 3500];
      for (let i = 0; i < 4; i++) {
        const res = chain.append({
          eventId: `id-${i}`,
          actor: `actor-${i}`,
          action: `ACT_${i}`,
          payloadJson: payloads[i],
          timestampMs: times[i]
        });
        assert.equal(res.ok, true);
      }

      const validEntries = chain.entries();
      const cloneEntries = () => validEntries.map((e) => ({ ...e }));

      // Valid full chain & valid prefix
      assert.deepEqual(customVerifier.verifyChain(validEntries), { valid: true, length: 4 });
      assert.deepEqual(customVerifier.verifyChain(validEntries.slice(0, 2)), { valid: true, length: 2 });

      // Wrong genesisHash must fail at index 0
      const wrongGenesisRes = defaultVerifier.verifyChain(validEntries);
      assert.equal(wrongGenesisRes.valid, false);
      assert.equal(wrongGenesisRes.brokenAtIndex, 0);
      assert.equal(typeof wrongGenesisRes.reason, 'string');

      // Non-array inputs -> brokenAtIndex: -1
      for (const nonArr of [null, undefined, {}, '[]', 42, true]) {
        const r = customVerifier.verifyChain(nonArr);
        assert.equal(r.valid, false, `non-array ${String(nonArr)} must fail`);
        assert.equal(r.brokenAtIndex, -1);
        assert.equal(typeof r.reason, 'string');
        assert.ok(r.reason.length > 0);
      }

      // Non-object / null element at index 0 and index 2
      {
        const c0 = cloneEntries();
        c0[0] = null;
        const r0 = customVerifier.verifyChain(c0);
        assert.equal(r0.valid, false);
        assert.equal(r0.brokenAtIndex, 0);

        const c2 = cloneEntries();
        c2[2] = 'not-an-object';
        const r2 = customVerifier.verifyChain(c2);
        assert.equal(r2.valid, false);
        assert.equal(r2.brokenAtIndex, 2);
      }

      // Wrong seq even WITH validly recomputed entryHash & re-linked downstream
      {
        const c = cloneEntries();
        c[1].seq = 3;
        c[1].entryHash = computeEntryHash(c[1]);
        c[2].prevHash = c[1].entryHash;
        c[2].entryHash = computeEntryHash(c[2]);
        c[3].prevHash = c[2].entryHash;
        c[3].entryHash = computeEntryHash(c[3]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1, 'seq mismatch must fail at index 1');
      }

      // Truncated prefix [e1, e2] -> fails at index 0
      {
        const r = customVerifier.verifyChain(cloneEntries().slice(1));
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 0);
      }

      // Deleted middle entry [e0, e2, e3] -> fails at index 1
      {
        const c = cloneEntries();
        c.splice(1, 1);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }

      // Swapped entries [e0, e2, e1, e3] -> fails at index 1
      {
        const c = cloneEntries();
        [c[1], c[2]] = [c[2], c[1]];
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }

      // Broken prevHash at index 2 even WITH validly recomputed entryHash
      {
        const c = cloneEntries();
        c[2].prevHash = 'a'.repeat(64);
        c[2].entryHash = computeEntryHash(c[2]);
        c[3].prevHash = c[2].entryHash;
        c[3].entryHash = computeEntryHash(c[3]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 2);
      }

      // Non-finite timestampMs at index 1
      for (const badTs of [Number.NaN, Number.POSITIVE_INFINITY, '2000', null]) {
        const c = cloneEntries();
        c[1].timestampMs = badTs;
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }

      // Clock regression at index 2 even WITH validly recomputed entryHash & re-linked downstream
      {
        const c = cloneEntries();
        c[2].timestampMs = 1999;
        c[2].entryHash = computeEntryHash(c[2]);
        c[3].prevHash = c[2].entryHash;
        c[3].entryHash = computeEntryHash(c[3]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 2, 'clock regression in candidateEntries must fail at index 2');
      }

      // Duplicate eventId at index 2 even WITH validly recomputed entryHash & re-linked downstream
      {
        const c = cloneEntries();
        c[2].eventId = c[0].eventId;
        c[2].entryHash = computeEntryHash(c[2]);
        c[3].prevHash = c[2].entryHash;
        c[3].entryHash = computeEntryHash(c[3]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 2, 'duplicate eventId in candidateEntries must fail at index 2');
      }

      // Tamper payloadJson alone -> fails at index 1
      {
        const c = cloneEntries();
        c[1].payloadJson = '{"step":999}';
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }

      // Tamper payloadJson + payloadHash (without updating entryHash) -> fails at index 1
      {
        const c = cloneEntries();
        c[1].payloadJson = '{"step":999}';
        c[1].payloadHash = sha256(c[1].payloadJson);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }

      // Tamper payloadHash ONLY + recompute entryHash & re-link downstream (payloadJson untouched)
      // Must fail at index 1 because payloadHash !== sha256(payloadJson)
      {
        const c = cloneEntries();
        c[1].payloadHash = sha256('forged-payload');
        c[1].entryHash = computeEntryHash(c[1]);
        c[2].prevHash = c[1].entryHash;
        c[2].entryHash = computeEntryHash(c[2]);
        c[3].prevHash = c[2].entryHash;
        c[3].entryHash = computeEntryHash(c[3]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1, 'mismatched payloadHash must be caught even if entryHash matches it');
      }

      // Tamper each header field individually (actor, action, eventId, timestampMs) without updating entryHash
      for (const [field, val] of [
        ['actor', 'forged-actor'],
        ['action', 'FORGED_ACT'],
        ['eventId', 'forged-id'],
        ['timestampMs', 2001]
      ]) {
        const c = cloneEntries();
        c[1][field] = val;
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false, `tampering ${field} must fail`);
        assert.equal(r.brokenAtIndex, 1, `tampering ${field} at index 1 must report brokenAtIndex 1`);
      }

      // Re-forged entry 1 (valid payloadHash & entryHash) without updating entry 2 -> breaks at index 2
      {
        const c = cloneEntries();
        c[1].payloadJson = '{"step":999}';
        c[1].payloadHash = sha256(c[1].payloadJson);
        c[1].entryHash = computeEntryHash(c[1]);
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 2);
      }

      // Multiple broken indices -> must return the FIRST failing index
      {
        const c = cloneEntries();
        c[1].actor = 'bad1';
        c[3].action = 'bad3';
        const r = customVerifier.verifyChain(c);
        assert.equal(r.valid, false);
        assert.equal(r.brokenAtIndex, 1);
      }
    }

    // 5. Cross-instance isolation
    {
      const c1 = createAuditChain();
      const c2 = createAuditChain();
      assert.equal(
        c1.append({ eventId: 'shared-id', actor: 'a', action: 'X', payloadJson: '{"i":1}', timestampMs: 10 }).ok,
        true
      );
      assert.equal(
        c2.append({ eventId: 'shared-id', actor: 'b', action: 'Y', payloadJson: '{"i":2}', timestampMs: 10 }).ok,
        true
      );
      assert.equal(c1.entries().length, 1);
      assert.equal(c2.entries().length, 1);
      assert.equal(c1.entries()[0].actor, 'a');
      assert.equal(c2.entries()[0].actor, 'b');
    }
  },

  D3_HIERARCHICAL_QUOTA_BUCKET: async (createQuotaLimiter) => {
    // 1. Default cost = 1, invalid cost validation, check-order (INVALID_COST before quota), zero debit
    {
      let now = 1000;
      const limiter = createQuotaLimiter({
        tenantCapacity: 10,
        tenantRefillPerSec: 2,
        userCapacity: 5,
        userRefillPerSec: 1,
        nowMs: () => now
      });

      const invalidCosts = [0, -1, -100, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '1', null];
      for (const cost of invalidCosts) {
        const res = limiter.consume({ tenantId: 't1', userId: 'u1', cost });
        assert.equal(res.allowed, false, `cost=${String(cost)} must be denied`);
        assert.equal(res.reason, 'INVALID_COST', `cost=${String(cost)} must return INVALID_COST`);
      }

      // Default cost = 1 proves invalid costs caused zero debit
      const r1 = limiter.consume({ tenantId: 't1', userId: 'u1' });
      assert.equal(r1.allowed, true);
      assertClose(r1.userRemaining, 4, 1e-9, 'default cost=1 userRemaining');
      assertClose(r1.tenantRemaining, 9, 1e-9, 'default cost=1 tenantRemaining');

      // Exact drain to 0 must succeed
      const r2 = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 4 });
      assert.equal(r2.allowed, true);
      assertClose(r2.userRemaining, 0, 1e-9, 'exact drain userRemaining');
      assertClose(r2.tenantRemaining, 5, 1e-9, 'exact drain tenantRemaining');

      // Even when userTokens === 0, invalid cost MUST return INVALID_COST (not USER_QUOTA)
      const invAtZero = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 0 });
      assert.equal(invAtZero.allowed, false);
      assert.equal(invAtZero.reason, 'INVALID_COST');
    }

    // 2. Continuous sub-second refill, capacity capping, and backward clock clamping
    {
      let now = 10_000;
      const limiter = createQuotaLimiter({
        tenantCapacity: 20,
        tenantRefillPerSec: 10,
        userCapacity: 5,
        userRefillPerSec: 10,
        nowMs: () => now
      });

      const drain = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 5 });
      assert.equal(drain.allowed, true);
      assertClose(drain.userRemaining, 0);
      assertClose(drain.tenantRemaining, 15);

      // Advance 250ms -> refills 2.5 tokens (catches integer-second truncation)
      now += 250;
      const subSec = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 2 });
      assert.equal(subSec.allowed, true, 'sub-second continuous refill must accumulate 2.5 tokens');
      assertClose(subSec.userRemaining, 0.5);
      assertClose(subSec.tenantRemaining, 15.5);

      // Advance far past full -> must cap strictly at capacity
      now += 60_000;
      const capped = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 1 });
      assert.equal(capped.allowed, true);
      assertClose(capped.userRemaining, 4, 1e-9, 'user bucket must cap at userCapacity');
      assertClose(capped.tenantRemaining, 19, 1e-9, 'tenant bucket must cap at tenantCapacity');

      // Backward clock must clamp elapsedSec to 0 (tokens MUST NOT decrease)
      now = 5_000;
      const afterBack = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 4 });
      assert.equal(afterBack.allowed, true, 'backward clock must not reduce tokens');
      assertClose(afterBack.userRemaining, 0);
      assertClose(afterBack.tenantRemaining, 15);
    }

    // 3. Atomic two-level check: TENANT_QUOTA denial MUST NOT debit user bucket!
    {
      let now = 1000;
      const limiter = createQuotaLimiter({
        tenantCapacity: 5,
        tenantRefillPerSec: 10,
        userCapacity: 5,
        userRefillPerSec: 0.1,
        nowMs: () => now
      });

      // u1 drains tenant t1 from 5 -> 1
      assert.equal(limiter.consume({ tenantId: 't1', userId: 'u1', cost: 4 }).allowed, true);

      // u2 (full at 5) requests 5 -> denied by TENANT_QUOTA, retryAfterMs = ceil((4/10)*1000) = 400
      const denied1 = limiter.consume({ tenantId: 't1', userId: 'u2', cost: 5 });
      assert.equal(denied1.allowed, false);
      assert.equal(denied1.reason, 'TENANT_QUOTA');
      assert.equal(denied1.retryAfterMs, 400);

      // Immediately at same timestamp: u2 consumes 1 -> userRemaining MUST be 4 (not debited by denied call!)
      const proofNow = limiter.consume({ tenantId: 't1', userId: 'u2', cost: 1 });
      assert.equal(proofNow.allowed, true);
      assertClose(proofNow.userRemaining, 4, 1e-9, 'TENANT_QUOTA denial leaked user bucket tokens');
      assertClose(proofNow.tenantRemaining, 0);

      // u3 (full at 5) requests 5 when tenant is 0 -> denied TENANT_QUOTA, retryAfterMs = 500
      const denied2 = limiter.consume({ tenantId: 't1', userId: 'u3', cost: 5 });
      assert.equal(denied2.allowed, false);
      assert.equal(denied2.reason, 'TENANT_QUOTA');
      assert.equal(denied2.retryAfterMs, 500);

      // Advance by retryAfterMs (500ms): tenant refills to 5; u3 refills slowly (0.1/s) so only succeeds if untouched!
      now += denied2.retryAfterMs;
      const retryOk = limiter.consume({ tenantId: 't1', userId: 'u3', cost: 5 });
      assert.equal(retryOk.allowed, true, 'u3 must succeed after retryAfterMs with intact user bucket');
      assertClose(retryOk.userRemaining, 0);
      assertClose(retryOk.tenantRemaining, 0);
    }

    // 4. Atomic two-level check: USER_QUOTA denial MUST NOT debit tenant bucket!
    {
      let now = 1000;
      const limiter = createQuotaLimiter({
        tenantCapacity: 10,
        tenantRefillPerSec: 1,
        userCapacity: 3,
        userRefillPerSec: 1,
        nowMs: () => now
      });

      assert.equal(limiter.consume({ tenantId: 't1', userId: 'u1', cost: 2 }).allowed, true);

      // u1 has 1, t1 has 8; requesting 2 fails USER_QUOTA
      const denied = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 2 });
      assert.equal(denied.allowed, false);
      assert.equal(denied.reason, 'USER_QUOTA');
      assert.equal(denied.retryAfterMs, 1000);

      // u2 consumes 1 immediately -> tenantRemaining must be 7 (proving tenant was still 8!)
      const u2Res = limiter.consume({ tenantId: 't1', userId: 'u2', cost: 1 });
      assert.equal(u2Res.allowed, true);
      assertClose(u2Res.userRemaining, 2);
      assertClose(u2Res.tenantRemaining, 7, 'USER_QUOTA denial leaked tenant bucket tokens');

      // u1 still has its 1 token intact
      const u1Res = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 1 });
      assert.equal(u1Res.allowed, true);
      assertClose(u1Res.userRemaining, 0);
      assertClose(u1Res.tenantRemaining, 6);
    }

    // 5. Check-order precedence when BOTH user and tenant are insufficient
    {
      let now = 1000;
      const limiter = createQuotaLimiter({
        tenantCapacity: 5,
        tenantRefillPerSec: 5,
        userCapacity: 5,
        userRefillPerSec: 1,
        nowMs: () => now
      });

      // u1 -> 2, t1 -> 2
      assert.equal(limiter.consume({ tenantId: 't1', userId: 'u1', cost: 3 }).allowed, true);
      // u2 -> 4, t1 -> 1 (tenant has FEWER tokens than u1!)
      assert.equal(limiter.consume({ tenantId: 't1', userId: 'u2', cost: 1 }).allowed, true);

      // u1 requests cost=3: user (2 < 3) AND tenant (1 < 3) are BOTH short; user check MUST run first!
      const bothShort = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 3 });
      assert.equal(bothShort.allowed, false);
      assert.equal(bothShort.reason, 'USER_QUOTA', 'USER_QUOTA must take precedence over TENANT_QUOTA');
      assert.equal(bothShort.retryAfterMs, 1000, 'retryAfterMs must reflect user deficit bucket');

      // Zero debit to either bucket
      const checkIntact = limiter.consume({ tenantId: 't1', userId: 'u1', cost: 1 });
      assert.equal(checkIntact.allowed, true);
      assertClose(checkIntact.userRemaining, 1);
      assertClose(checkIntact.tenantRemaining, 0);
    }

    // 6. Exact retryAfterMs Math.ceil rounding & retry-after-wait guarantee (both USER and TENANT deficits)
    {
      // Fractional ms < 0.5 (1000/3 = 333.333... -> ceil = 334, catches floor & round!)
      let now = 1000;
      const userDeficitLimiter = createQuotaLimiter({
        tenantCapacity: 100,
        tenantRefillPerSec: 10,
        userCapacity: 5,
        userRefillPerSec: 3,
        nowMs: () => now
      });
      assert.equal(userDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 5 }).allowed, true);
      const dUser = userDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 });
      assert.equal(dUser.allowed, false);
      assert.equal(dUser.reason, 'USER_QUOTA');
      assert.equal(dUser.retryAfterMs, 334, 'retryAfterMs must use Math.ceil');

      now += 333;
      const stillShort = userDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 });
      assert.equal(stillShort.allowed, false, 'must still be denied 1ms before retryAfterMs');
      assert.equal(stillShort.reason, 'USER_QUOTA');
      assert.equal(stillShort.retryAfterMs, 1);

      now += 1;
      const nowOk = userDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 });
      assert.equal(nowOk.allowed, true, 'must succeed once nowMs() advances by retryAfterMs');

      // Tenant-only deficit with fractional ms < 0.5
      now = 1000;
      const tenantDeficitLimiter = createQuotaLimiter({
        tenantCapacity: 5,
        tenantRefillPerSec: 3,
        userCapacity: 100,
        userRefillPerSec: 10,
        nowMs: () => now
      });
      assert.equal(tenantDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 5 }).allowed, true);
      const dTenant = tenantDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 });
      assert.equal(dTenant.allowed, false);
      assert.equal(dTenant.reason, 'TENANT_QUOTA');
      assert.equal(dTenant.retryAfterMs, 334);

      now += 333;
      assert.equal(tenantDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 }).allowed, false);
      now += 1;
      assert.equal(tenantDeficitLimiter.consume({ tenantId: 't', userId: 'u', cost: 1 }).allowed, true);

      // Fractional ms > 0.5 (2000/7 = 285.714... -> ceil = 286)
      now = 1000;
      const fracHigh = createQuotaLimiter({
        tenantCapacity: 100,
        tenantRefillPerSec: 10,
        userCapacity: 5,
        userRefillPerSec: 7,
        nowMs: () => now
      });
      assert.equal(fracHigh.consume({ tenantId: 't', userId: 'u', cost: 5 }).allowed, true);
      const dHigh = fracHigh.consume({ tenantId: 't', userId: 'u', cost: 2 });
      assert.equal(dHigh.allowed, false);
      assert.equal(dHigh.reason, 'USER_QUOTA');
      assert.equal(dHigh.retryAfterMs, 286);

      now += 285;
      assert.equal(fracHigh.consume({ tenantId: 't', userId: 'u', cost: 2 }).allowed, false);
      now += 1;
      assert.equal(fracHigh.consume({ tenantId: 't', userId: 'u', cost: 2 }).allowed, true);
    }

    // 7. cost > capacity handling (positive number or Infinity, zero debit)
    {
      let now = 1000;
      const limU = createQuotaLimiter({
        tenantCapacity: 20,
        tenantRefillPerSec: 2,
        userCapacity: 5,
        userRefillPerSec: 1,
        nowMs: () => now
      });
      const overUser = limU.consume({ tenantId: 't1', userId: 'u1', cost: 6 });
      assert.equal(overUser.allowed, false);
      assert.equal(overUser.reason, 'USER_QUOTA');
      assert.equal(typeof overUser.retryAfterMs, 'number');
      assert.ok(!Number.isNaN(overUser.retryAfterMs) && overUser.retryAfterMs > 0);
      const afterOverU = limU.consume({ tenantId: 't1', userId: 'u1', cost: 5 });
      assert.equal(afterOverU.allowed, true, 'over-capacity user denial must not debit');
      assertClose(afterOverU.userRemaining, 0);
      assertClose(afterOverU.tenantRemaining, 15);

      const limT = createQuotaLimiter({
        tenantCapacity: 5,
        tenantRefillPerSec: 1,
        userCapacity: 20,
        userRefillPerSec: 2,
        nowMs: () => now
      });
      const overTenant = limT.consume({ tenantId: 't1', userId: 'u1', cost: 6 });
      assert.equal(overTenant.allowed, false);
      assert.equal(overTenant.reason, 'TENANT_QUOTA');
      assert.equal(typeof overTenant.retryAfterMs, 'number');
      assert.ok(!Number.isNaN(overTenant.retryAfterMs) && overTenant.retryAfterMs > 0);
      const afterOverT = limT.consume({ tenantId: 't1', userId: 'u1', cost: 5 });
      assert.equal(afterOverT.allowed, true, 'over-capacity tenant denial must not debit');
      assertClose(afterOverT.userRemaining, 15);
      assertClose(afterOverT.tenantRemaining, 0);
    }

    // 8. Multi-tenant (tenantId, userId) scoping & cross-instance isolation
    {
      let now = 1000;
      const lim1 = createQuotaLimiter({
        tenantCapacity: 10,
        tenantRefillPerSec: 1,
        userCapacity: 4,
        userRefillPerSec: 1,
        nowMs: () => now
      });
      const lim2 = createQuotaLimiter({
        tenantCapacity: 10,
        tenantRefillPerSec: 1,
        userCapacity: 4,
        userRefillPerSec: 1,
        nowMs: () => now
      });

      // Drain ('tenantA', 'alice') completely
      const a1 = lim1.consume({ tenantId: 'tenantA', userId: 'alice', cost: 4 });
      assert.equal(a1.allowed, true);
      assertClose(a1.userRemaining, 0);
      assertClose(a1.tenantRemaining, 6);
      assert.equal(lim1.consume({ tenantId: 'tenantA', userId: 'alice', cost: 1 }).reason, 'USER_QUOTA');

      // Same userId 'alice' in 'tenantB' MUST have an independent full user & tenant bucket!
      const b1 = lim1.consume({ tenantId: 'tenantB', userId: 'alice', cost: 4 });
      assert.equal(b1.allowed, true, 'same userId in different tenant must have independent bucket');
      assertClose(b1.userRemaining, 0);
      assertClose(b1.tenantRemaining, 6);

      // Different user 'bob' in 'tenantA' shares tenantA's remaining 6 tokens, with fresh user bucket 4
      const aBob = lim1.consume({ tenantId: 'tenantA', userId: 'bob', cost: 4 });
      assert.equal(aBob.allowed, true);
      assertClose(aBob.userRemaining, 0);
      assertClose(aBob.tenantRemaining, 2);

      // Cross-instance isolation: lim2's ('tenantA', 'alice') must be completely untouched
      const inst2Res = lim2.consume({ tenantId: 'tenantA', userId: 'alice', cost: 4 });
      assert.equal(inst2Res.allowed, true, 'state must not leak across limiter instances');
      assertClose(inst2Res.userRemaining, 0);
      assertClose(inst2Res.tenantRemaining, 6);
    }
  }
};
