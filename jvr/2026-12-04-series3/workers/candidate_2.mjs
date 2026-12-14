import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const RUNTIME_TEST_SUITES_S3 = {
  D1_ESCROW_SPLITTER_SETTLEMENT: async (createEscrow) => {
    assert.equal(typeof createEscrow, 'function');

    let now = 1_000;
    const escrow = createEscrow({
      feeBps: 333,
      nowMs: () => now
    });

    const inspect = (id) => escrow.inspect(id);

    const open = (id, amount, expiresAtMs = 10_000, buyerId = 'buyer', sellerId = 'seller') =>
      escrow.open({
        escrowId: id,
        buyerId,
        sellerId,
        amount,
        expiresAtMs
      });

    const assertConservation = (id) => {
      const s = inspect(id);
      assert.ok(s, `Expected escrow ${id} to exist`);
      assert.equal(
        s.remaining + s.releasedToSeller + s.platformFee + s.refundedToBuyer,
        s.initialAmount,
        `Conservation invariant violated for ${id}`
      );
    };

    const assertUnchanged = (id, before) => {
      assert.deepEqual(inspect(id), before, `Failed operation mutated escrow ${id}`);
    };

    // ------------------------------------------------------------
    // 1. OPEN VALIDATION AND INITIAL STATE
    // ------------------------------------------------------------

    const invalidAmounts = [
      0,
      -1,
      1.5,
      NaN,
      Infinity,
      -Infinity,
      Number.MAX_SAFE_INTEGER + 1
    ];

    for (let i = 0; i < invalidAmounts.length; i++) {
      const id = `invalid-amount-${i}`;
      const result = open(id, invalidAmounts[i]);

      assert.equal(result.ok, false, `Invalid amount accepted: ${invalidAmounts[i]}`);
      assert.equal(inspect(id), null, 'Invalid open created an escrow');
    }

    const invalidExpirations = [
      now,
      now - 1,
      undefined,
      null,
      '2000'
    ];

    for (let i = 0; i < invalidExpirations.length; i++) {
      const id = `invalid-expiry-${i}`;
      const result = open(id, 100, invalidExpirations[i]);

      assert.equal(result.ok, false, 'Invalid expiration accepted');
      assert.equal(inspect(id), null, 'Invalid expiration created an escrow');
    }

    assert.equal(
      open('same-party', 100, 10_000, 'same', 'same').ok,
      false,
      'Buyer and seller must differ'
    );

    // Failed opening must not reserve the escrow ID.
    assert.equal(open('recoverable', 0).ok, false);
    const recovered = open('recoverable', 100);
    assert.equal(recovered.ok, true);
    assert.equal(recovered.state, 'HELD');
    assert.equal(recovered.escrowId, 'recoverable');

    const initial = inspect('recoverable');
    assert.equal(initial.initialAmount, 100);
    assert.equal(initial.remaining, 100);
    assert.equal(initial.releasedToSeller, 0);
    assert.equal(initial.platformFee, 0);
    assert.equal(initial.refundedToBuyer, 0);
    assert.equal(initial.state, 'HELD');
    assert.equal(initial.buyerId, 'buyer');
    assert.equal(initial.sellerId, 'seller');
    assert.equal(initial.expiresAtMs, 10_000);

    // Duplicate escrow IDs must not overwrite existing state.
    const duplicateBefore = inspect('recoverable');
    assert.equal(open('recoverable', 999).ok, false);
    assertUnchanged('recoverable', duplicateBefore);

    // ------------------------------------------------------------
    // 2. INSPECT MUST RETURN DEFENSIVE COPIES
    // ------------------------------------------------------------

    const exposed = inspect('recoverable');
    exposed.escrowId = 'tampered';
    exposed.buyerId = 'tampered';
    exposed.sellerId = 'tampered';
    exposed.initialAmount = 0;
    exposed.remaining = 0;
    exposed.releasedToSeller = 999;
    exposed.platformFee = 999;
    exposed.refundedToBuyer = 999;
    exposed.state = 'SETTLED';
    exposed.expiresAtMs = -1;

    assert.equal(inspect('recoverable').escrowId, 'recoverable');
    assert.equal(inspect('recoverable').remaining, 100);
    assert.equal(inspect('recoverable').state, 'HELD');
    assertConservation('recoverable');

    // ------------------------------------------------------------
    // 3. PARTIAL RELEASE, FEE ROUNDING AND IDEMPOTENCY
    // ------------------------------------------------------------

    assert.equal(open('mixed', 1001).ok, true);

    const mixedInitial = inspect('mixed');

    // Empty idempotency key must fail without mutation.
    assert.equal(
      escrow.release({
        escrowId: 'mixed',
        idempotencyKey: '',
        amount: 1
      }).ok,
      false
    );
    assertUnchanged('mixed', mixedInitial);

    // Invalid amount must not reserve an otherwise usable key.
    const invalidReleaseAmounts = [
      0,
      -1,
      1.5,
      NaN,
      Infinity,
      Number.MAX_SAFE_INTEGER + 1,
      1002
    ];

    for (const amount of invalidReleaseAmounts) {
      const before = inspect('mixed');
      const result = escrow.release({
        escrowId: 'mixed',
        idempotencyKey: 'release-retry',
        amount
      });

      assert.equal(result.ok, false);
      assertUnchanged('mixed', before);
    }

    const firstRelease = escrow.release({
      escrowId: 'mixed',
      idempotencyKey: 'release-retry',
      amount: 101
    });

    assert.equal(firstRelease.ok, true);
    assert.equal(firstRelease.fee, 3);
    assert.equal(firstRelease.sellerNet, 98);
    assert.equal(firstRelease.remaining, 900);
    assert.equal(firstRelease.state, 'HELD');

    let mixedState = inspect('mixed');
    assert.equal(mixedState.releasedToSeller, 98);
    assert.equal(mixedState.platformFee, 3);
    assert.equal(mixedState.remaining, 900);
    assertConservation('mixed');

    // Duplicate key across release and refund must be rejected.
    const beforeDuplicate = inspect('mixed');
    const crossOperationDuplicate = escrow.refund({
      escrowId: 'mixed',
      idempotencyKey: 'release-retry',
      amount: 1
    });

    assert.equal(crossOperationDuplicate.ok, false);
    assert.equal(crossOperationDuplicate.reason, 'DUPLICATE_KEY');
    assertUnchanged('mixed', beforeDuplicate);

    // A different key permits a partial refund.
    const firstRefund = escrow.refund({
      escrowId: 'mixed',
      idempotencyKey: 'refund-one',
      amount: 200
    });

    assert.equal(firstRefund.ok, true);
    assert.equal(firstRefund.refunded, 200);
    assert.equal(firstRefund.remaining, 700);
    assert.equal(firstRefund.state, 'HELD');
    assertConservation('mixed');

    // A refund key must also be unavailable to release.
    const beforeReverseDuplicate = inspect('mixed');
    const reverseDuplicate = escrow.release({
      escrowId: 'mixed',
      idempotencyKey: 'refund-one',
      amount: 1
    });

    assert.equal(reverseDuplicate.ok, false);
    assert.equal(reverseDuplicate.reason, 'DUPLICATE_KEY');
    assertUnchanged('mixed', beforeReverseDuplicate);

    // Invalid refund must not consume its idempotency key.
    const beforeInvalidRefund = inspect('mixed');

    const invalidRefund = escrow.refund({
      escrowId: 'mixed',
      idempotencyKey: 'refund-retry',
      amount: 0
    });

    assert.equal(invalidRefund.ok, false);
    assertUnchanged('mixed', beforeInvalidRefund);

    // Failed refund key remains usable.
    const retryRefund = escrow.refund({
      escrowId: 'mixed',
      idempotencyKey: 'refund-retry',
      amount: 1
    });

    assert.equal(retryRefund.ok, true);
    assert.equal(retryRefund.refunded, 1);
    assertConservation('mixed');

    // Complete settlement using remaining balance.
    const finalMixedRelease = escrow.release({
      escrowId: 'mixed',
      idempotencyKey: 'release-final',
      amount: 699
    });

    assert.equal(finalMixedRelease.ok, true);
    assert.equal(finalMixedRelease.fee, Math.floor((699 * 333) / 10_000));
    assert.equal(finalMixedRelease.sellerNet, 699 - Math.floor((699 * 333) / 10_000));
    assert.equal(finalMixedRelease.remaining, 0);
    assert.equal(finalMixedRelease.state, 'SETTLED');

    mixedState = inspect('mixed');
    assert.equal(mixedState.state, 'SETTLED');
    assert.equal(mixedState.remaining, 0);
    assert.equal(
      mixedState.releasedToSeller,
      98 + 699 - Math.floor((699 * 333) / 10_000)
    );
    assert.equal(
      mixedState.platformFee,
      3 + Math.floor((699 * 333) / 10_000)
    );
    assert.equal(mixedState.refundedToBuyer, 201);
    assertConservation('mixed');

    // A settled escrow cannot be released or refunded again.
    const settledBefore = inspect('mixed');

    assert.equal(
      escrow.release({
        escrowId: 'mixed',
        idempotencyKey: 'after-settlement-release',
        amount: 1
      }).ok,
      false
    );

    assert.equal(
      escrow.refund({
        escrowId: 'mixed',
        idempotencyKey: 'after-settlement-refund',
        amount: 1
      }).ok,
      false
    );

    assertUnchanged('mixed', settledBefore);

    // ------------------------------------------------------------
    // 4. EXPIRATION: RELEASE BLOCKED, REFUND STILL PERMITTED
    // ------------------------------------------------------------

    assert.equal(open('expires-exactly', 100).ok, true);

    now = 10_000;

    const expiredBefore = inspect('expires-exactly');

    const expiredRelease = escrow.release({
      escrowId: 'expires-exactly',
      idempotencyKey: 'expired-retry',
      amount: 10
    });

    assert.equal(expiredRelease.ok, false);
    assert.equal(expiredRelease.reason, 'EXPIRED');
    assertUnchanged('expires-exactly', expiredBefore);

    // Failed expired release must not reserve its key.
    const expiredRefund = escrow.refund({
      escrowId: 'expires-exactly',
      idempotencyKey: 'expired-retry',
      amount: 10
    });

    assert.equal(expiredRefund.ok, true);
    assert.equal(expiredRefund.refunded, 10);
    assert.equal(expiredRefund.remaining, 90);
    assert.equal(expiredRefund.state, 'HELD');
    assertConservation('expires-exactly');

    // ------------------------------------------------------------
    // 5. DISPUTE BLOCKS NORMAL SETTLEMENT OPERATIONS
    // ------------------------------------------------------------

    now = 1_000;

    assert.equal(open('seller-dispute', 1000).ok, true);

    const partialBeforeDispute = escrow.release({
      escrowId: 'seller-dispute',
      idempotencyKey: 'pre-dispute',
      amount: 101
    });

    assert.equal(partialBeforeDispute.ok, true);
    assertConservation('seller-dispute');

    const disputeResult = escrow.dispute({
      escrowId: 'seller-dispute'
    });

    assert.equal(disputeResult.ok, true);
    assert.equal(disputeResult.state, 'DISPUTED');

    const disputedBefore = inspect('seller-dispute');

    const disputedRelease = escrow.release({
      escrowId: 'seller-dispute',
      idempotencyKey: 'disputed-release',
      amount: 1
    });

    assert.equal(disputedRelease.ok, false);
    assert.equal(disputedRelease.reason, 'DISPUTED');

    const disputedRefund = escrow.refund({
      escrowId: 'seller-dispute',
      idempotencyKey: 'disputed-refund',
      amount: 1
    });

    assert.equal(disputedRefund.ok, false);
    assert.equal(disputedRefund.reason, 'DISPUTED');

    assertUnchanged('seller-dispute', disputedBefore);

    // Invalid winner cannot resolve or mutate dispute.
    const invalidResolution = escrow.resolveDispute({
      escrowId: 'seller-dispute',
      winner: 'INVALID'
    });

    assert.equal(invalidResolution.ok, false);
    assertUnchanged('seller-dispute', disputedBefore);

    // SELLER wins: remaining amount settles with the correct fee.
    const sellerResolution = escrow.resolveDispute({
      escrowId: 'seller-dispute',
      winner: 'SELLER'
    });

    const sellerRemainder = 899;
    const sellerRemainderFee = Math.floor((sellerRemainder * 333) / 10_000);

    assert.equal(sellerResolution.ok, true);
    assert.equal(sellerResolution.state, 'SETTLED');
    assert.equal(
      sellerResolution.releasedToSeller,
      98 + sellerRemainder - sellerRemainderFee
    );
    assert.equal(
      sellerResolution.platformFee,
      3 + sellerRemainderFee
    );
    assert.equal(sellerResolution.refundedToBuyer, 0);

    const sellerFinal = inspect('seller-dispute');
    assert.equal(sellerFinal.remaining, 0);
    assert.equal(sellerFinal.state, 'SETTLED');
    assertConservation('seller-dispute');

    assert.equal(
      escrow.resolveDispute({
        escrowId: 'seller-dispute',
        winner: 'SELLER'
      }).ok,
      false
    );

    // BUYER wins: all remaining funds are refunded.
    assert.equal(open('buyer-dispute', 500).ok, true);

    const buyerDispute = escrow.dispute({
      escrowId: 'buyer-dispute'
    });

    assert.equal(buyerDispute.ok, true);

    const buyerResolution = escrow.resolveDispute({
      escrowId: 'buyer-dispute',
      winner: 'BUYER'
    });

    assert.equal(buyerResolution.ok, true);
    assert.equal(buyerResolution.state, 'SETTLED');
    assert.equal(buyerResolution.releasedToSeller, 0);
    assert.equal(buyerResolution.platformFee, 0);
    assert.equal(buyerResolution.refundedToBuyer, 500);

    assert.equal(inspect('buyer-dispute').remaining, 0);
    assertConservation('buyer-dispute');

    // ------------------------------------------------------------
    // 6. IDEMPOTENCY KEYS ARE SCOPED PER ESCROW
    // ------------------------------------------------------------

    assert.equal(open('scope-one', 100).ok, true);
    assert.equal(open('scope-two', 100).ok, true);

    assert.equal(
      escrow.release({
        escrowId: 'scope-one',
        idempotencyKey: 'shared-key',
        amount: 10
      }).ok,
      true
    );

    assert.equal(
      escrow.release({
        escrowId: 'scope-two',
        idempotencyKey: 'shared-key',
        amount: 10
      }).ok,
      true
    );

    assertConservation('scope-one');
    assertConservation('scope-two');

    // ------------------------------------------------------------
    // 7. FEE BOUNDARIES AND DEFAULT CONFIGURATION
    // ------------------------------------------------------------

    const zeroFee = createEscrow({
      feeBps: 0,
      nowMs: () => now
    });

    assert.equal(
      zeroFee.open({
        escrowId: 'zero-fee',
        buyerId: 'b',
        sellerId: 's',
        amount: 101,
        expiresAtMs: 10_000
      }).ok,
      true
    );

    const zeroFeeRelease = zeroFee.release({
      escrowId: 'zero-fee',
      idempotencyKey: 'zero-fee-key',
      amount: 101
    });

    assert.equal(zeroFeeRelease.ok, true);
    assert.equal(zeroFeeRelease.fee, 0);
    assert.equal(zeroFeeRelease.sellerNet, 101);

    const maximumFee = createEscrow({
      feeBps: 10_000,
      nowMs: () => now
    });

    assert.equal(
      maximumFee.open({
        escrowId: 'maximum-fee',
        buyerId: 'b',
        sellerId: 's',
        amount: 101,
        expiresAtMs: 10_000
      }).ok,
      true
    );

    const maximumFeeRelease = maximumFee.release({
      escrowId: 'maximum-fee',
      idempotencyKey: 'maximum-fee-key',
      amount: 101
    });

    assert.equal(maximumFeeRelease.ok, true);
    assert.equal(maximumFeeRelease.fee, 101);
    assert.equal(maximumFeeRelease.sellerNet, 0);
    assert.equal(maximumFeeRelease.remaining, 0);

    const defaults = createEscrow({
      nowMs: () => now
    });

    assert.equal(
      defaults.open({
        escrowId: 'default-fee',
        buyerId: 'b',
        sellerId: 's',
        amount: 101,
        expiresAtMs: 10_000
      }).ok,
      true
    );

    const defaultFeeRelease = defaults.release({
      escrowId: 'default-fee',
      idempotencyKey: 'default-fee-key',
      amount: 101
    });

    assert.equal(defaultFeeRelease.ok, true);
    assert.equal(defaultFeeRelease.fee, 2);
    assert.equal(defaultFeeRelease.sellerNet, 99);

    // ------------------------------------------------------------
    // 8. UNKNOWN ESCROW HANDLING
    // ------------------------------------------------------------

    assert.equal(inspect('does-not-exist'), null);

    assert.equal(
      escrow.release({
        escrowId: 'does-not-exist',
        idempotencyKey: 'unknown-release',
        amount: 1
      }).ok,
      false
    );

    assert.equal(
      escrow.refund({
        escrowId: 'does-not-exist',
        idempotencyKey: 'unknown-refund',
        amount: 1
      }).ok,
      false
    );

    assert.equal(
      escrow.dispute({
        escrowId: 'does-not-exist'
      }).ok,
      false
    );

    assert.equal(
      escrow.resolveDispute({
        escrowId: 'does-not-exist',
        winner: 'BUYER'
      }).ok,
      false
    );
  },

  D2_HASH_CHAIN_AUDIT_LOG: async (createAuditChain) => {
    assert.equal(typeof createAuditChain, 'function');

    const sha256 = (value) =>
      createHash('sha256').update(value, 'utf8').digest('hex');

    const genesisHash = 'a'.repeat(64);

    const makeEntry = (
      seq,
      prevHash,
      eventId,
      actor,
      action,
      payloadJson,
      timestampMs
    ) => {
      const payloadHash = sha256(payloadJson);

      const entryHash = sha256(
        `${seq}|${prevHash}|${eventId}|${actor}|${action}|${timestampMs}|${payloadHash}`
      );

      return {
        seq,
        prevHash,
        eventId,
        actor,
        action,
        payloadJson,
        timestampMs,
        payloadHash,
        entryHash
      };
    };

    const recomputeEntryHash = (entry) => ({
      ...entry,
      entryHash: sha256(
        `${entry.seq}|${entry.prevHash}|${entry.eventId}|${entry.actor}|${entry.action}|${entry.timestampMs}|${entry.payloadHash}`
      )
    });

    const chain = createAuditChain({ genesisHash });

    // ------------------------------------------------------------
    // 1. EMPTY CHAIN AND GENESIS HASH
    // ------------------------------------------------------------

    assert.deepEqual(chain.entries(), []);

    const emptyVerification = chain.verifyChain([]);

    assert.equal(emptyVerification.valid, true);
    assert.equal(emptyVerification.length, 0);

    const firstResult = chain.append({
      eventId: 'event-1',
      actor: 'system',
      action: 'CREATE',
      payloadJson: '{"amount":100}',
      timestampMs: 100
    });

    assert.equal(firstResult.ok, true);

    const firstOriginal = { ...firstResult.entry };

    assert.equal(firstOriginal.seq, 1);
    assert.equal(firstOriginal.prevHash, genesisHash);
    assert.equal(firstOriginal.payloadHash, sha256('{"amount":100}'));

    assert.equal(
      firstOriginal.entryHash,
      sha256(
        `1|${genesisHash}|event-1|system|CREATE|100|${firstOriginal.payloadHash}`
      )
    );

    assert.equal(firstOriginal.entryHash.length, 64);
    assert.equal(firstOriginal.entryHash, firstOriginal.entryHash.toLowerCase());

    // ------------------------------------------------------------
    // 2. APPEND RETURN VALUES MUST BE DEFENSIVE COPIES
    // ------------------------------------------------------------

    firstResult.entry.seq = 999;
    firstResult.entry.prevHash = 'f'.repeat(64);
    firstResult.entry.eventId = 'tampered';
    firstResult.entry.actor = 'tampered';
    firstResult.entry.action = 'TAMPERED';
    firstResult.entry.payloadJson = '{"tampered":true}';
    firstResult.entry.timestampMs = -1;
    firstResult.entry.payloadHash = 'b'.repeat(64);
    firstResult.entry.entryHash = 'c'.repeat(64);

    const secondResult = chain.append({
      eventId: 'event-2',
      actor: 'admin',
      action: 'UPDATE',
      payloadJson: '{"status":"active"}',
      timestampMs: 100
    });

    assert.equal(secondResult.ok, true);
    assert.equal(secondResult.entry.seq, 2);
    assert.equal(secondResult.entry.prevHash, firstOriginal.entryHash);

    // Equal timestamps are explicitly valid.
    assert.equal(secondResult.entry.timestampMs, 100);

    const thirdResult = chain.append({
      eventId: 'event-3',
      actor: 'worker',
      action: 'DELETE',
      payloadJson: '',
      timestampMs: 101
    });

    assert.equal(thirdResult.ok, true);
    assert.equal(thirdResult.entry.seq, 3);
    assert.equal(thirdResult.entry.prevHash, secondResult.entry.entryHash);
    assert.equal(thirdResult.entry.payloadHash, sha256(''));

    // ------------------------------------------------------------
    // 3. INVALID APPENDS MUST NOT MUTATE THE CHAIN
    // ------------------------------------------------------------

    const invalidAppendCases = [
      {
        eventId: '',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-actor',
        actor: '',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-action',
        actor: 'actor',
        action: '',
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-event-type',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: {},
        timestampMs: 102
      },
      {
        eventId: 123,
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-actor-type',
        actor: null,
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-action-type',
        actor: 'actor',
        action: 10,
        payloadJson: '{}',
        timestampMs: 102
      },
      {
        eventId: 'bad-payload-type',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: null,
        timestampMs: 102
      },
      {
        eventId: 'bad-timestamp-type',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: '102'
      },
      {
        eventId: 'bad-timestamp-nan',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: NaN
      },
      {
        eventId: 'bad-timestamp-infinity',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: Infinity
      },
      {
        eventId: 'bad-timestamp-negative-infinity',
        actor: 'actor',
        action: 'ACTION',
        payloadJson: '{}',
        timestampMs: -Infinity
      }
    ];

    for (const input of invalidAppendCases) {
      const before = chain.entries();
      const result = chain.append(input);

      assert.equal(result.ok, false);
      assert.deepEqual(chain.entries(), before);
    }

    // Invalid payload must not reserve its event ID.
    const repairedInvalidEvent = chain.append({
      eventId: 'bad-payload-type',
      actor: 'actor',
      action: 'ACTION',
      payloadJson: '{}',
      timestampMs: 102
    });

    assert.equal(repairedInvalidEvent.ok, true);
    assert.equal(repairedInvalidEvent.entry.seq, 4);

    // ------------------------------------------------------------
    // 4. DUPLICATE EVENT AND CLOCK REGRESSION
    // ------------------------------------------------------------

    const beforeDuplicate = chain.entries();

    const duplicateEvent = chain.append({
      eventId: 'event-1',
      actor: 'another-actor',
      action: 'ANOTHER_ACTION',
      payloadJson: '{}',
      timestampMs: 103
    });

    assert.equal(duplicateEvent.ok, false);
    assert.equal(duplicateEvent.reason, 'DUPLICATE_EVENT');
    assert.deepEqual(chain.entries(), beforeDuplicate);

    const beforeRegression = chain.entries();

    const regression = chain.append({
      eventId: 'clock-retry',
      actor: 'system',
      action: 'CLOCK_TEST',
      payloadJson: '{}',
      timestampMs: 99
    });

    assert.equal(regression.ok, false);
    assert.equal(regression.reason, 'CLOCK_REGRESSION');
    assert.deepEqual(chain.entries(), beforeRegression);

    // Clock rejection must not reserve eventId.
    const clockRetry = chain.append({
      eventId: 'clock-retry',
      actor: 'system',
      action: 'CLOCK_TEST',
      payloadJson: '{}',
      timestampMs: 102
    });

    assert.equal(clockRetry.ok, true);
    assert.equal(clockRetry.entry.seq, 5);

    // ------------------------------------------------------------
    // 5. ENTRIES MUST BE DEFENSIVE DEEP COPIES
    // ------------------------------------------------------------

    const exposedEntries = chain.entries();
    const originalEntries = chain.entries();

    exposedEntries[0].eventId = 'mutated';
    exposedEntries[0].entryHash = 'f'.repeat(64);
    exposedEntries[1].payloadJson = 'tampered';
    exposedEntries[2].seq = 999;
    exposedEntries[3].timestampMs = -999;
    exposedEntries.push({ seq: 999 });
    exposedEntries.splice(1, 1);

    assert.deepEqual(chain.entries(), originalEntries);
    assert.equal(chain.entries().length, 5);

    const nextAppend = chain.append({
      eventId: 'event-6',
      actor: 'auditor',
      action: 'VERIFY',
      payloadJson: '{"verified":true}',
      timestampMs: 103
    });

    assert.equal(nextAppend.ok, true);
    assert.equal(nextAppend.entry.seq, 6);
    assert.equal(
      nextAppend.entry.prevHash,
      originalEntries[4].entryHash
    );

    // ------------------------------------------------------------
    // 6. INTERNAL CHAIN VERIFICATION
    // ------------------------------------------------------------

    const storedEntries = chain.entries();

    const internalVerification = chain.verifyChain(storedEntries);

    assert.equal(internalVerification.valid, true);
    assert.equal(internalVerification.length, storedEntries.length);

    // Non-array input must fail with index -1.
    const nonArrayVerification = chain.verifyChain('not-an-array');

    assert.equal(nonArrayVerification.valid, false);
    assert.equal(nonArrayVerification.brokenAtIndex, -1);

    // Null entry must fail at its first position.
    const nullEntryVerification = chain.verifyChain([null]);

    assert.equal(nullEntryVerification.valid, false);
    assert.equal(nullEntryVerification.brokenAtIndex, 0);

    // ------------------------------------------------------------
    // 7. INDEPENDENTLY GENERATED VALID CANDIDATE CHAIN
    // ------------------------------------------------------------

    const independentFirst = makeEntry(
      1,
      genesisHash,
      'independent-1',
      'external',
      'CREATE',
      '{"external":1}',
      200
    );

    const independentSecond = makeEntry(
      2,
      independentFirst.entryHash,
      'independent-2',
      'external',
      'UPDATE',
      '{"external":2}',
      201
    );

    const independentCandidate = [
      independentFirst,
      independentSecond
    ];

    const independentVerification = chain.verifyChain(independentCandidate);

    assert.equal(independentVerification.valid, true);
    assert.equal(independentVerification.length, 2);

    // ------------------------------------------------------------
    // 8. FIRST-FAILURE INDEX AND SEQUENCE VALIDATION
    // ------------------------------------------------------------

    const wrongSequence = storedEntries.map((entry) => ({ ...entry }));
    wrongSequence[1].seq = 99;
    wrongSequence[1] = recomputeEntryHash(wrongSequence[1]);

    let verification = chain.verifyChain(wrongSequence);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // ------------------------------------------------------------
    // 9. PREVIOUS-HASH LINK VALIDATION
    // ------------------------------------------------------------

    const brokenLink = storedEntries.map((entry) => ({ ...entry }));
    brokenLink[1].prevHash = 'f'.repeat(64);
    brokenLink[1] = recomputeEntryHash(brokenLink[1]);

    verification = chain.verifyChain(brokenLink);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // ------------------------------------------------------------
    // 10. TIMESTAMP FINITENESS AND MONOTONICITY
    // ------------------------------------------------------------

    const regressedTimestamp = storedEntries.map((entry) => ({ ...entry }));

    regressedTimestamp[1].timestampMs =
      regressedTimestamp[0].timestampMs - 1;

    regressedTimestamp[1] = recomputeEntryHash(regressedTimestamp[1]);

    verification = chain.verifyChain(regressedTimestamp);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    const invalidCandidateTimestamp = storedEntries.map((entry) => ({ ...entry }));

    invalidCandidateTimestamp[1].timestampMs = Infinity;
    invalidCandidateTimestamp[1] = recomputeEntryHash(
      invalidCandidateTimestamp[1]
    );

    verification = chain.verifyChain(invalidCandidateTimestamp);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // ------------------------------------------------------------
    // 11. DUPLICATE EVENT IDS IN CANDIDATE CHAIN
    // ------------------------------------------------------------

    const duplicatedCandidate = storedEntries.map((entry) => ({ ...entry }));

    duplicatedCandidate[2].eventId = duplicatedCandidate[0].eventId;
    duplicatedCandidate[2] = recomputeEntryHash(duplicatedCandidate[2]);

    verification = chain.verifyChain(duplicatedCandidate);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 2);

    // ------------------------------------------------------------
    // 12. PAYLOAD HASH VALIDATION
    // ------------------------------------------------------------

    const brokenPayloadHash = storedEntries.map((entry) => ({ ...entry }));

    brokenPayloadHash[1].payloadHash = 'f'.repeat(64);
    brokenPayloadHash[1] = recomputeEntryHash(brokenPayloadHash[1]);

    verification = chain.verifyChain(brokenPayloadHash);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // Payload modification without changing its hash must fail.
    const modifiedPayload = storedEntries.map((entry) => ({ ...entry }));

    modifiedPayload[1].payloadJson = '{"tampered":true}';

    verification = chain.verifyChain(modifiedPayload);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // ------------------------------------------------------------
    // 13. ENTRY HASH VALIDATION
    // ------------------------------------------------------------

    const brokenEntryHash = storedEntries.map((entry) => ({ ...entry }));

    brokenEntryHash[2].entryHash = 'e'.repeat(64);

    verification = chain.verifyChain(brokenEntryHash);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 2);

    // Actor/action/event modification must also invalidate its hash.
    const modifiedActor = storedEntries.map((entry) => ({ ...entry }));

    modifiedActor[1].actor = 'forged-actor';

    verification = chain.verifyChain(modifiedActor);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 1);

    // ------------------------------------------------------------
    // 14. GENESIS HASH MUST BE APPLIED TO INDEPENDENT CANDIDATES
    // ------------------------------------------------------------

    const wrongGenesisCandidate = [
      makeEntry(
        1,
        'b'.repeat(64),
        'wrong-genesis-event',
        'external',
        'CREATE',
        '{}',
        100
      )
    ];

    verification = chain.verifyChain(wrongGenesisCandidate);

    assert.equal(verification.valid, false);
    assert.equal(verification.brokenAtIndex, 0);

    // ------------------------------------------------------------
    // 15. DEFAULT GENESIS HASH
    // ------------------------------------------------------------

    const defaultChain = createAuditChain();

    const defaultAppend = defaultChain.append({
      eventId: 'default-genesis',
      actor: 'system',
      action: 'CREATE',
      payloadJson: '{}',
      timestampMs: 1
    });

    assert.equal(defaultAppend.ok, true);
    assert.equal(defaultAppend.entry.prevHash, '0'.repeat(64));
    assert.equal(defaultChain.verifyChain(defaultChain.entries()).valid, true);
  },

  D3_HIERARCHICAL_QUOTA_BUCKET: async (createQuotaLimiter) => {
    assert.equal(typeof createQuotaLimiter, 'function');

    const assertAllowed = (result, message = 'Expected request to be allowed') => {
      assert.equal(result.allowed, true, message);
    };

    const assertDenied = (
      result,
      reason,
      message = 'Expected request to be denied'
    ) => {
      assert.equal(result.allowed, false, message);
      assert.equal(result.reason, reason);
    };

    const assertPositiveRetry = (result) => {
      assert.ok(
        result.retryAfterMs === Infinity ||
        (
          typeof result.retryAfterMs === 'number' &&
          result.retryAfterMs > 0
        ),
        'Denied request must provide positive retryAfterMs or Infinity'
      );
    };

    // ------------------------------------------------------------
    // 1. INVALID COST MUST NOT DEBIT EITHER BUCKET
    // ------------------------------------------------------------

    let now = 0;

    const invalidCostLimiter = createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 1,
      userCapacity: 3,
      userRefillPerSec: 1,
      nowMs: () => now
    });

    const invalidCosts = [
      0,
      -1,
      1.5,
      NaN,
      Infinity,
      -Infinity,
      Number.MAX_SAFE_INTEGER + 1,
      '1',
      null
    ];

    for (const cost of invalidCosts) {
      const result = invalidCostLimiter.consume({
        tenantId: 'invalid-tenant',
        userId: 'invalid-user',
        cost
      });

      assertDenied(result, 'INVALID_COST');
    }

    // Full capacities must remain available after invalid requests.
    const afterInvalidCosts = invalidCostLimiter.consume({
      tenantId: 'invalid-tenant',
      userId: 'invalid-user',
      cost: 3
    });

    assertAllowed(afterInvalidCosts);
    assert.equal(afterInvalidCosts.userRemaining, 0);
    assert.equal(afterInvalidCosts.tenantRemaining, 0);

    // ------------------------------------------------------------
    // 2. DEFAULT COST IS ONE
    // ------------------------------------------------------------

    const defaultCostLimiter = createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 1,
      userCapacity: 4,
      userRefillPerSec: 1,
      nowMs: () => now
    });

    const defaultCostResult = defaultCostLimiter.consume({
      tenantId: 'default-tenant',
      userId: 'default-user'
    });

    assertAllowed(defaultCostResult);
    assert.equal(defaultCostResult.userRemaining, 3);
    assert.equal(defaultCostResult.tenantRemaining, 4);

    // ------------------------------------------------------------
    // 3. TENANT DENIAL MUST NOT DEBIT THE USER BUCKET
    // ------------------------------------------------------------

    let atomicClock = 0;

    const tenantAtomicityLimiter = createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 1,
      userCapacity: 10,
      userRefillPerSec: 1e-12,
      nowMs: () => atomicClock
    });

    const exhaustTenant = tenantAtomicityLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'alice',
      cost: 5
    });

    assertAllowed(exhaustTenant);
    assert.equal(exhaustTenant.userRemaining, 5);
    assert.equal(exhaustTenant.tenantRemaining, 0);

    const tenantDenied = tenantAtomicityLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'alice',
      cost: 5
    });

    assertDenied(tenantDenied, 'TENANT_QUOTA');
    assertPositiveRetry(tenantDenied);

    // Refill tenant to capacity. User refill is negligible.
    atomicClock = 5_000;

    const afterTenantDenial = tenantAtomicityLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'alice',
      cost: 5
    });

    // If tenant denial partially debited the user bucket,
    // this exact-capacity request will fail.
    assertAllowed(
      afterTenantDenial,
      'Tenant denial incorrectly debited the user bucket'
    );

    assert.ok(
      Math.abs(afterTenantDenial.userRemaining) < 1e-8,
      'Unexpected user balance after atomic debit'
    );

    assert.ok(
      Math.abs(afterTenantDenial.tenantRemaining) < 1e-8,
      'Unexpected tenant balance after atomic debit'
    );

    // ------------------------------------------------------------
    // 4. USER DENIAL MUST NOT DEBIT THE TENANT BUCKET
    // ------------------------------------------------------------

    let userAtomicClock = 0;

    const userAtomicityLimiter = createQuotaLimiter({
      tenantCapacity: 10,
      tenantRefillPerSec: 1e-12,
      userCapacity: 2,
      userRefillPerSec: 1e-12,
      nowMs: () => userAtomicClock
    });

    const exhaustUser = userAtomicityLimiter.consume({
      tenantId: 'user-atomic-tenant',
      userId: 'alice',
      cost: 2
    });

    assertAllowed(exhaustUser);
    assert.equal(exhaustUser.userRemaining, 0);
    assert.equal(exhaustUser.tenantRemaining, 8);

    // Both buckets are insufficient for cost 9.
    // User quota must take precedence over tenant quota.
    const bothInsufficient = userAtomicityLimiter.consume({
      tenantId: 'user-atomic-tenant',
      userId: 'alice',
      cost: 9
    });

    assertDenied(bothInsufficient, 'USER_QUOTA');
    assertPositiveRetry(bothInsufficient);

    const userDenied = userAtomicityLimiter.consume({
      tenantId: 'user-atomic-tenant',
      userId: 'alice',
      cost: 1
    });

    assertDenied(userDenied, 'USER_QUOTA');
    assertPositiveRetry(userDenied);

    // Another user can still consume the tenant's original balance.
    const otherUser = userAtomicityLimiter.consume({
      tenantId: 'user-atomic-tenant',
      userId: 'bob',
      cost: 8
    });

    assertAllowed(
      otherUser,
      'User denial incorrectly debited the shared tenant bucket'
    );

    assert.equal(otherUser.tenantRemaining, 0);
    assert.equal(otherUser.userRemaining, 0);

    // ------------------------------------------------------------
    // 5. TENANT BUCKET IS SHARED ACROSS USERS
    // ------------------------------------------------------------

    let sharedClock = 0;

    const sharedTenantLimiter = createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 1e-12,
      userCapacity: 3,
      userRefillPerSec: 1e-12,
      nowMs: () => sharedClock
    });

    const userOne = sharedTenantLimiter.consume({
      tenantId: 'shared-tenant',
      userId: 'user-one',
      cost: 3
    });

    assertAllowed(userOne);
    assert.equal(userOne.tenantRemaining, 0);

    const userTwo = sharedTenantLimiter.consume({
      tenantId: 'shared-tenant',
      userId: 'user-two',
      cost: 1
    });

    assertDenied(userTwo, 'TENANT_QUOTA');
    assertPositiveRetry(userTwo);

    // ------------------------------------------------------------
    // 6. SAME USER ID IN DIFFERENT TENANTS MUST BE INDEPENDENT
    // ------------------------------------------------------------

    let crossTenantClock = 0;

    const crossTenantLimiter = createQuotaLimiter({
      tenantCapacity: 2,
      tenantRefillPerSec: 1e-12,
      userCapacity: 1,
      userRefillPerSec: 1e-12,
      nowMs: () => crossTenantClock
    });

    const firstTenant = crossTenantLimiter.consume({
      tenantId: 'tenant-A',
      userId: 'shared-user',
      cost: 1
    });

    assertAllowed(firstTenant);
    assert.equal(firstTenant.userRemaining, 0);
    assert.equal(firstTenant.tenantRemaining, 1);

    const secondTenant = crossTenantLimiter.consume({
      tenantId: 'tenant-B',
      userId: 'shared-user',
      cost: 1
    });

    assertAllowed(
      secondTenant,
      'User bucket incorrectly leaked across tenants'
    );

    assert.equal(secondTenant.userRemaining, 0);
    assert.equal(secondTenant.tenantRemaining, 1);

    // Existing first-tenant user bucket must remain exhausted.
    const firstTenantAgain = crossTenantLimiter.consume({
      tenantId: 'tenant-A',
      userId: 'shared-user',
      cost: 1
    });

    assertDenied(firstTenantAgain, 'USER_QUOTA');

    // ------------------------------------------------------------
    // 7. DIFFERENT LIMITER INSTANCES MUST NOT SHARE STATE
    // ------------------------------------------------------------

    const isolatedInstance = createQuotaLimiter({
      tenantCapacity: 2,
      tenantRefillPerSec: 1e-12,
      userCapacity: 1,
      userRefillPerSec: 1e-12,
      nowMs: () => crossTenantClock
    });

    const isolatedResult = isolatedInstance.consume({
      tenantId: 'tenant-A',
      userId: 'shared-user',
      cost: 1
    });

    assertAllowed(
      isolatedResult,
      'Quota state leaked across limiter instances'
    );

    assert.equal(isolatedResult.userRemaining, 0);
    assert.equal(isolatedResult.tenantRemaining, 1);

    // ------------------------------------------------------------
    // 8. CONTINUOUS REFILL AND CAPACITY CLAMPING
    // ------------------------------------------------------------

    let refillClock = 0;

    const refillLimiter = createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 2,
      userCapacity: 5,
      userRefillPerSec: 2,
      nowMs: () => refillClock
    });

    const initialDrain = refillLimiter.consume({
      tenantId: 'refill-tenant',
      userId: 'refill-user',
      cost: 5
    });

    assertAllowed(initialDrain);
    assert.equal(initialDrain.userRemaining, 0);
    assert.equal(initialDrain.tenantRemaining, 0);

    // Refill at two tokens per second for two seconds.
    refillClock = 2_000;

    const afterRefill = refillLimiter.consume({
      tenantId: 'refill-tenant',
      userId: 'refill-user',
      cost: 4
    });

    assertAllowed(afterRefill);
    assert.equal(afterRefill.userRemaining, 0);
    assert.equal(afterRefill.tenantRemaining, 0);

    // Both buckets should now have one token.
    const refillBoundary = refillLimiter.consume({
      tenantId: 'refill-tenant',
      userId: 'refill-user',
      cost: 1
    });

    assertDenied(refillBoundary, 'USER_QUOTA');

    // ------------------------------------------------------------
    // 9. CLOCK REGRESSION MUST NOT DECREASE TOKENS
    // ------------------------------------------------------------

    let backwardClock = 0;

    const backwardLimiter = createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 1,
      userCapacity: 5,
      userRefillPerSec: 1,
      nowMs: () => backwardClock
    });

    const backwardInitial = backwardLimiter.consume({
      tenantId: 'backward-tenant',
      userId: 'backward-user',
      cost: 5
    });

    assertAllowed(backwardInitial);

    backwardClock = 3_000;

    const partialRefill = backwardLimiter.consume({
      tenantId: 'backward-tenant',
      userId: 'backward-user',
      cost: 1
    });

    assertAllowed(partialRefill);
    assert.equal(partialRefill.userRemaining, 2);
    assert.equal(partialRefill.tenantRemaining, 2);

    // Move clock backwards. No tokens may be lost.
    backwardClock = 1_000;

    const afterBackwardClock = backwardLimiter.consume({
      tenantId: 'backward-tenant',
      userId: 'backward-user',
      cost: 2
    });

    assertAllowed(
      afterBackwardClock,
      'Backward clock movement incorrectly decreased tokens'
    );

    assert.equal(afterBackwardClock.userRemaining, 0);
    assert.equal(afterBackwardClock.tenantRemaining, 0);

    // ------------------------------------------------------------
    // 10. USER QUOTA RETRY TIME MUST BE CEIL-ROUNDED
    // ------------------------------------------------------------

    let userRetryClock = 0;

    const userRetryLimiter = createQuotaLimiter({
      tenantCapacity: 10,
      tenantRefillPerSec: 10,
      userCapacity: 3,
      userRefillPerSec: 3,
      nowMs: () => userRetryClock
    });

    const drainUserRetry = userRetryLimiter.consume({
      tenantId: 'user-retry-tenant',
      userId: 'user-retry-user',
      cost: 3
    });

    assertAllowed(drainUserRetry);

    const userRetryDenied = userRetryLimiter.consume({
      tenantId: 'user-retry-tenant',
      userId: 'user-retry-user',
      cost: 2
    });

    assertDenied(userRetryDenied, 'USER_QUOTA');
    assert.equal(userRetryDenied.retryAfterMs, 667);

    // The request must succeed after the reported retry interval.
    userRetryClock += userRetryDenied.retryAfterMs;

    const userRetryRecovered = userRetryLimiter.consume({
      tenantId: 'user-retry-tenant',
      userId: 'user-retry-user',
      cost: 2
    });

    assertAllowed(
      userRetryRecovered,
      'User quota did not recover after retryAfterMs'
    );

    assert.ok(userRetryRecovered.userRemaining >= 0);
    assert.ok(userRetryRecovered.tenantRemaining >= 0);

    // ------------------------------------------------------------
    // 11. TENANT QUOTA RETRY TIME MUST BE CEIL-ROUNDED
    // ------------------------------------------------------------

    let tenantRetryClock = 0;

    const tenantRetryLimiter = createQuotaLimiter({
      tenantCapacity: 2,
      tenantRefillPerSec: 3,
      userCapacity: 10,
      userRefillPerSec: 10,
      nowMs: () => tenantRetryClock
    });

    const drainTenantRetry = tenantRetryLimiter.consume({
      tenantId: 'tenant-retry',
      userId: 'tenant-retry-user',
      cost: 2
    });

    assertAllowed(drainTenantRetry);

    const tenantRetryDenied = tenantRetryLimiter.consume({
      tenantId: 'tenant-retry',
      userId: 'tenant-retry-user',
      cost: 2
    });

    assertDenied(tenantRetryDenied, 'TENANT_QUOTA');
    assert.equal(tenantRetryDenied.retryAfterMs, 667);

    // The request must succeed after the reported retry interval.
    tenantRetryClock += tenantRetryDenied.retryAfterMs;

    const tenantRetryRecovered = tenantRetryLimiter.consume({
      tenantId: 'tenant-retry',
      userId: 'tenant-retry-user',
      cost: 2
    });

    assertAllowed(
      tenantRetryRecovered,
      'Tenant quota did not recover after retryAfterMs'
    );

    assert.ok(tenantRetryRecovered.userRemaining >= 0);
    assert.ok(tenantRetryRecovered.tenantRemaining >= 0);

    // ------------------------------------------------------------
    // 12. COST EXCEEDING CAPACITY MUST FAIL CLOSED
    // ------------------------------------------------------------

    const oversizedLimiter = createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 1,
      userCapacity: 3,
      userRefillPerSec: 1,
      nowMs: () => 0
    });

    const oversizedResult = oversizedLimiter.consume({
      tenantId: 'oversized-tenant',
      userId: 'oversized-user',
      cost: 4
    });

    assertDenied(oversizedResult, 'USER_QUOTA');
    assertPositiveRetry(oversizedResult);

    // ------------------------------------------------------------
    // 13. EXACT TOKEN BOUNDARY MUST BE ALLOWED
    // ------------------------------------------------------------

    const exactBoundaryLimiter = createQuotaLimiter({
      tenantCapacity: 7,
      tenantRefillPerSec: 1,
      userCapacity: 7,
      userRefillPerSec: 1,
      nowMs: () => 0
    });

    const exactBoundary = exactBoundaryLimiter.consume({
      tenantId: 'boundary-tenant',
      userId: 'boundary-user',
      cost: 7
    });

    assertAllowed(exactBoundary);
    assert.equal(exactBoundary.userRemaining, 0);
    assert.equal(exactBoundary.tenantRemaining, 0);

    // A further positive-cost request must be denied.
    const beyondBoundary = exactBoundaryLimiter.consume({
      tenantId: 'boundary-tenant',
      userId: 'boundary-user',
      cost: 1
    });

    assertDenied(beyondBoundary, 'USER_QUOTA');
    assertPositiveRetry(beyondBoundary);
  }
};
