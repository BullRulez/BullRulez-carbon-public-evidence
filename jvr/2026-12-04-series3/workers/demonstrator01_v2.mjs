import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const sha256 = (value) =>
  createHash('sha256').update(value, 'utf8').digest('hex');

const assertRejected = (result, message = 'Expected rejection') => {
  assert.equal(result?.ok, false, message);
};

const assertDenied = (result, reason, message = 'Expected denial') => {
  assert.equal(result?.allowed, false, message);
  if (reason !== undefined) {
    assert.equal(result.reason, reason, message);
  }
};

const assertAllowed = (result, message = 'Expected allowance') => {
  assert.equal(result?.allowed, true, message);
  assert.equal(typeof result.userRemaining, 'number');
  assert.equal(typeof result.tenantRemaining, 'number');
};

const cloneEntries = (entries) => entries.map((entry) => ({ ...entry }));

const makeAuditEntry = (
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
    entryHash,
  };
};

export const RUNTIME_TEST_SUITES_S3 = {
  D1_ESCROW_SPLITTER_SETTLEMENT: async (createEscrow) => {
    assert.equal(typeof createEscrow, 'function');

    let now = 1000;
    const feeBps = 333;

    const escrow = await createEscrow({
      feeBps,
      nowMs: () => now,
    });

    const inspect = (id) => escrow.inspect(id);

    const assertUnchangedAfterRejection = async (id, operation) => {
      const before = await inspect(id);
      const result = await operation();

      assertRejected(result);
      assert.deepEqual(await inspect(id), before);

      return result;
    };

    const assertConserved = async (id) => {
      const state = await inspect(id);
      assert.ok(state);

      assert.equal(
        state.remaining +
          state.releasedToSeller +
          state.platformFee +
          state.refundedToBuyer,
        state.initialAmount,
        `Conservation invariant failed for escrow ${id}`
      );

      return state;
    };

    // Unknown escrow inspection and operations.
    assert.equal(await inspect('missing'), null);

    await assertUnchangedAfterRejection('missing', () =>
      escrow.release({
        escrowId: 'missing',
        idempotencyKey: 'missing-key',
        amount: 1,
      })
    );

    await assertUnchangedAfterRejection('missing', () =>
      escrow.refund({
        escrowId: 'missing',
        idempotencyKey: 'missing-key',
        amount: 1,
      })
    );

    assertRejected(await escrow.dispute({ escrowId: 'missing' }));

    assertRejected(
      await escrow.resolveDispute({
        escrowId: 'missing',
        winner: 'BUYER',
      })
    );

    // Opening validation must not create partial records.
    const invalidOpenCases = [
      { escrowId: 'bad-zero', buyerId: 'b', sellerId: 's', amount: 0, expiresAtMs: 5000 },
      { escrowId: 'bad-negative', buyerId: 'b', sellerId: 's', amount: -1, expiresAtMs: 5000 },
      { escrowId: 'bad-fraction', buyerId: 'b', sellerId: 's', amount: 1.5, expiresAtMs: 5000 },
      { escrowId: 'bad-nan', buyerId: 'b', sellerId: 's', amount: NaN, expiresAtMs: 5000 },
      { escrowId: 'bad-infinity', buyerId: 'b', sellerId: 's', amount: Infinity, expiresAtMs: 5000 },
      {
        escrowId: 'bad-unsafe',
        buyerId: 'b',
        sellerId: 's',
        amount: Number.MAX_SAFE_INTEGER + 1,
        expiresAtMs: 5000,
      },
      { escrowId: 'bad-same-party', buyerId: 'same', sellerId: 'same', amount: 100, expiresAtMs: 5000 },
      { escrowId: 'bad-expired', buyerId: 'b', sellerId: 's', amount: 100, expiresAtMs: now },
      { escrowId: 'bad-past', buyerId: 'b', sellerId: 's', amount: 100, expiresAtMs: now - 1 },
      { escrowId: 'bad-expiry-type', buyerId: 'b', sellerId: 's', amount: 100, expiresAtMs: '5000' },
    ];

    for (const input of invalidOpenCases) {
      assertRejected(await escrow.open(input));
      assert.equal(await inspect(input.escrowId), null);
    }

    // Open a primary escrow.
    const opened = await escrow.open({
      escrowId: 'primary',
      buyerId: 'buyer-1',
      sellerId: 'seller-1',
      amount: 10003,
      expiresAtMs: 5000,
    });

    assert.deepEqual(opened, {
      ok: true,
      escrowId: 'primary',
      state: 'HELD',
    });

    const initialState = {
      escrowId: 'primary',
      buyerId: 'buyer-1',
      sellerId: 'seller-1',
      initialAmount: 10003,
      remaining: 10003,
      releasedToSeller: 0,
      platformFee: 0,
      refundedToBuyer: 0,
      state: 'HELD',
      expiresAtMs: 5000,
    };

    assert.deepEqual(await inspect('primary'), initialState);

    // Inspect must return an independent defensive copy.
    const inspectCopy = await inspect('primary');
    inspectCopy.escrowId = 'corrupted';
    inspectCopy.buyerId = 'attacker';
    inspectCopy.remaining = -999;
    inspectCopy.releasedToSeller = 999999;
    inspectCopy.platformFee = 999999;
    inspectCopy.refundedToBuyer = 999999;
    inspectCopy.state = 'CORRUPTED';
    inspectCopy.expiresAtMs = -1;

    assert.deepEqual(await inspect('primary'), initialState);

    // Duplicate opening must not overwrite an existing escrow.
    assertRejected(
      await escrow.open({
        escrowId: 'primary',
        buyerId: 'different-buyer',
        sellerId: 'different-seller',
        amount: 1,
        expiresAtMs: 9000,
      })
    );

    assert.deepEqual(await inspect('primary'), initialState);

    // Failed release must not reserve its idempotency key.
    await assertUnchangedAfterRejection('primary', () =>
      escrow.release({
        escrowId: 'primary',
        idempotencyKey: 'release-retry',
        amount: 0,
      })
    );

    await assertUnchangedAfterRejection('primary', () =>
      escrow.release({
        escrowId: 'primary',
        idempotencyKey: 'release-fraction',
        amount: 1.25,
      })
    );

    await assertUnchangedAfterRejection('primary', () =>
      escrow.release({
        escrowId: 'primary',
        idempotencyKey: '',
        amount: 1,
      })
    );

    await assertUnchangedAfterRejection('primary', () =>
      escrow.release({
        escrowId: 'primary',
        idempotencyKey: 7,
        amount: 1,
      })
    );

    // Invalid release attempts must leave valid keys available.
    const firstRelease = await escrow.release({
      escrowId: 'primary',
      idempotencyKey: 'release-retry',
      amount: 4001,
    });

    assert.deepEqual(firstRelease, {
      ok: true,
      sellerNet: 3868,
      fee: 133,
      remaining: 6002,
      state: 'HELD',
    });

    let primaryState = await assertConserved('primary');

    assert.equal(primaryState.releasedToSeller, 3868);
    assert.equal(primaryState.platformFee, 133);
    assert.equal(primaryState.remaining, 6002);

    // Idempotency is shared across release and refund.
    const afterFirstRelease = await inspect('primary');

    const duplicateCrossOperation = await escrow.refund({
      escrowId: 'primary',
      idempotencyKey: 'release-retry',
      amount: 1,
    });

    assertRejected(duplicateCrossOperation);
    assert.equal(duplicateCrossOperation.reason, 'DUPLICATE_KEY');
    assert.deepEqual(await inspect('primary'), afterFirstRelease);

    const duplicateRelease = await escrow.release({
      escrowId: 'primary',
      idempotencyKey: 'release-retry',
      amount: 1,
    });

    assertRejected(duplicateRelease);
    assert.equal(duplicateRelease.reason, 'DUPLICATE_KEY');
    assert.deepEqual(await inspect('primary'), afterFirstRelease);

    // Invalid refund must not reserve a key either.
    await assertUnchangedAfterRejection('primary', () =>
      escrow.refund({
        escrowId: 'primary',
        idempotencyKey: 'refund-retry',
        amount: 0,
      })
    );

    await assertUnchangedAfterRejection('primary', () =>
      escrow.refund({
        escrowId: 'primary',
        idempotencyKey: 'refund-unsafe',
        amount: Number.MAX_SAFE_INTEGER + 1,
      })
    );

    const partialRefund = await escrow.refund({
      escrowId: 'primary',
      idempotencyKey: 'refund-retry',
      amount: 1001,
    });

    assert.deepEqual(partialRefund, {
      ok: true,
      refunded: 1001,
      remaining: 5001,
      state: 'HELD',
    });

    primaryState = await assertConserved('primary');
    assert.equal(primaryState.refundedToBuyer, 1001);

    // Partial release followed by final release must settle exactly.
    const finalRelease = await escrow.release({
      escrowId: 'primary',
      idempotencyKey: 'release-tail',
      amount: 5001,
    });

    assert.deepEqual(finalRelease, {
      ok: true,
      sellerNet: 4835,
      fee: 166,
      remaining: 0,
      state: 'SETTLED',
    });

    primaryState = await assertConserved('primary');

    assert.equal(primaryState.releasedToSeller, 8703);
    assert.equal(primaryState.platformFee, 299);
    assert.equal(primaryState.refundedToBuyer, 1001);
    assert.equal(primaryState.remaining, 0);
    assert.equal(primaryState.state, 'SETTLED');

    // A settled escrow cannot be disputed or modified.
    const settledSnapshot = await inspect('primary');

    assertRejected(await escrow.dispute({ escrowId: 'primary' }));

    await assertUnchangedAfterRejection('primary', () =>
      escrow.refund({
        escrowId: 'primary',
        idempotencyKey: 'after-settlement',
        amount: 1,
      })
    );

    await assertUnchangedAfterRejection('primary', () =>
      escrow.release({
        escrowId: 'primary',
        idempotencyKey: 'after-settlement-release',
        amount: 1,
      })
    );

    assert.deepEqual(await inspect('primary'), settledSnapshot);

    // A failed operation on one escrow must not reserve a key on another.
    await escrow.open({
      escrowId: 'key-scope',
      buyerId: 'buyer-scope',
      sellerId: 'seller-scope',
      amount: 2,
      expiresAtMs: 9000,
    });

    const scopedRelease = await escrow.release({
      escrowId: 'key-scope',
      idempotencyKey: 'release-retry',
      amount: 1,
    });

    assert.equal(scopedRelease.ok, true);
    assert.equal(scopedRelease.remaining, 1);

    // Expiry blocks release, but not refund.
    await escrow.open({
      escrowId: 'expiry-case',
      buyerId: 'buyer-expiry',
      sellerId: 'seller-expiry',
      amount: 100,
      expiresAtMs: 2000,
    });

    now = 2000;

    const expiredRelease = await escrow.release({
      escrowId: 'expiry-case',
      idempotencyKey: 'expiry-key',
      amount: 50,
    });

    assertRejected(expiredRelease);
    assert.equal(expiredRelease.reason, 'EXPIRED');
    assert.equal((await inspect('expiry-case')).remaining, 100);

    // The expired rejection must not reserve the key.
    const expiredRefund = await escrow.refund({
      escrowId: 'expiry-case',
      idempotencyKey: 'expiry-key',
      amount: 50,
    });

    assert.deepEqual(expiredRefund, {
      ok: true,
      refunded: 50,
      remaining: 50,
      state: 'HELD',
    });

    const finalExpiredRefund = await escrow.refund({
      escrowId: 'expiry-case',
      idempotencyKey: 'expiry-final-refund',
      amount: 50,
    });

    assert.deepEqual(finalExpiredRefund, {
      ok: true,
      refunded: 50,
      remaining: 0,
      state: 'SETTLED',
    });

    await assertConserved('expiry-case');

    // Dispute blocks both release and refund.
    await escrow.open({
      escrowId: 'seller-dispute',
      buyerId: 'buyer-dispute-s',
      sellerId: 'seller-dispute-s',
      amount: 12345,
      expiresAtMs: 9000,
    });

    const disputed = await escrow.dispute({
      escrowId: 'seller-dispute',
    });

    assert.deepEqual(disputed, {
      ok: true,
      state: 'DISPUTED',
    });

    const disputedSnapshot = await inspect('seller-dispute');

    const blockedRelease = await escrow.release({
      escrowId: 'seller-dispute',
      idempotencyKey: 'disputed-release',
      amount: 1,
    });

    assertRejected(blockedRelease);
    assert.equal(blockedRelease.reason, 'DISPUTED');
    assert.deepEqual(await inspect('seller-dispute'), disputedSnapshot);

    const blockedRefund = await escrow.refund({
      escrowId: 'seller-dispute',
      idempotencyKey: 'disputed-refund',
      amount: 1,
    });

    assertRejected(blockedRefund);
    assert.equal(blockedRefund.reason, 'DISPUTED');
    assert.deepEqual(await inspect('seller-dispute'), disputedSnapshot);

    // Invalid dispute resolution must not mutate the escrow.
    await assertUnchangedAfterRejection('seller-dispute', () =>
      escrow.resolveDispute({
        escrowId: 'seller-dispute',
        winner: 'INVALID',
      })
    );

    const sellerResolution = await escrow.resolveDispute({
      escrowId: 'seller-dispute',
      winner: 'SELLER',
    });

    const sellerFee = Math.floor((12345 * feeBps) / 10000);
    const sellerNet = 12345 - sellerFee;

    assert.deepEqual(sellerResolution, {
      ok: true,
      state: 'SETTLED',
      releasedToSeller: sellerNet,
      platformFee: sellerFee,
      refundedToBuyer: 0,
    });

    const sellerResolvedState = await assertConserved('seller-dispute');

    assert.equal(sellerResolvedState.remaining, 0);
    assert.equal(sellerResolvedState.releasedToSeller, sellerNet);
    assert.equal(sellerResolvedState.platformFee, sellerFee);
    assert.equal(sellerResolvedState.refundedToBuyer, 0);
    assert.equal(sellerResolvedState.state, 'SETTLED');

    await assertUnchangedAfterRejection('seller-dispute', () =>
      escrow.resolveDispute({
        escrowId: 'seller-dispute',
        winner: 'SELLER',
      })
    );

    // A partial release before a buyer-winning dispute must be preserved.
    await escrow.open({
      escrowId: 'buyer-dispute',
      buyerId: 'buyer-dispute-b',
      sellerId: 'seller-dispute-b',
      amount: 9876,
      expiresAtMs: 9000,
    });

    const priorPartial = await escrow.release({
      escrowId: 'buyer-dispute',
      idempotencyKey: 'before-dispute',
      amount: 1000,
    });

    assert.deepEqual(priorPartial, {
      ok: true,
      sellerNet: 923,
      fee: 77,
      remaining: 8876,
      state: 'HELD',
    });

    assert.deepEqual(
      await escrow.dispute({ escrowId: 'buyer-dispute' }),
      { ok: true, state: 'DISPUTED' }
    );

    const buyerResolution = await escrow.resolveDispute({
      escrowId: 'buyer-dispute',
      winner: 'BUYER',
    });

    assert.deepEqual(buyerResolution, {
      ok: true,
      state: 'SETTLED',
      releasedToSeller: 923,
      platformFee: 77,
      refundedToBuyer: 8876,
    });

    const buyerResolvedState = await assertConserved('buyer-dispute');

    assert.equal(buyerResolvedState.remaining, 0);
    assert.equal(buyerResolvedState.releasedToSeller, 923);
    assert.equal(buyerResolvedState.platformFee, 77);
    assert.equal(buyerResolvedState.refundedToBuyer, 8876);
    assert.equal(buyerResolvedState.state, 'SETTLED');

    // Distinct instances must not share escrow records.
    const isolatedEscrow = await createEscrow({
      feeBps: 250,
      nowMs: () => now,
    });

    assert.equal(await isolatedEscrow.inspect('primary'), null);

    const isolatedOpen = await isolatedEscrow.open({
      escrowId: 'primary',
      buyerId: 'isolated-buyer',
      sellerId: 'isolated-seller',
      amount: 10,
      expiresAtMs: 9000,
    });

    assert.equal(isolatedOpen.ok, true);
    assert.equal((await isolatedEscrow.inspect('primary')).initialAmount, 10);
    assert.equal((await inspect('primary')).initialAmount, 10003);

    // Default fee basis points must also implement the specified rounding.
    const defaultFeeEscrow = await createEscrow({
      nowMs: () => now,
    });

    await defaultFeeEscrow.open({
      escrowId: 'default-fee',
      buyerId: 'default-buyer',
      sellerId: 'default-seller',
      amount: 101,
      expiresAtMs: 9000,
    });

    const defaultFeeRelease = await defaultFeeEscrow.release({
      escrowId: 'default-fee',
      idempotencyKey: 'default-fee-key',
      amount: 101,
    });

    assert.deepEqual(defaultFeeRelease, {
      ok: true,
      sellerNet: 99,
      fee: 2,
      remaining: 0,
      state: 'SETTLED',
    });

    await assertConserved('primary');
    await assertConserved('seller-dispute');
    await assertConserved('buyer-dispute');
    await assertConserved('expiry-case');
  },

  D2_HASH_CHAIN_AUDIT_LOG: async (createAuditChain) => {
    assert.equal(typeof createAuditChain, 'function');

    const genesisHash = 'a'.repeat(64);
    const chain = await createAuditChain({ genesisHash });

    const append = (overrides = {}) =>
      chain.append({
        eventId: 'event-default',
        actor: 'actor-default',
        action: 'action-default',
        payloadJson: JSON.stringify({ value: 1 }),
        timestampMs: 100,
        ...overrides,
      });

    const assertInvalidVerification = async (
      candidate,
      expectedIndex,
      message
    ) => {
      const result = await chain.verifyChain(candidate);

      assert.equal(result.valid, false, message);
      assert.equal(result.brokenAtIndex, expectedIndex, message);
      assert.equal(typeof result.reason, 'string', message);

      return result;
    };

    // First append must use sequence 1 and the supplied genesis hash.
    const firstResult = await append({
      eventId: 'event-1',
      actor: 'operator',
      action: 'CREATE',
      payloadJson: JSON.stringify({ amount: 100 }),
      timestampMs: 10,
    });

    assert.equal(firstResult.ok, true);

    const expectedFirst = makeAuditEntry(
      1,
      genesisHash,
      'event-1',
      'operator',
      'CREATE',
      JSON.stringify({ amount: 100 }),
      10
    );

    assert.deepEqual(firstResult.entry, expectedFirst);

    // The append response must be defensive.
    firstResult.entry.seq = 999;
    firstResult.entry.prevHash = 'corrupted';
    firstResult.entry.eventId = 'attacker-event';
    firstResult.entry.actor = 'attacker';
    firstResult.entry.action = 'TAMPER';
    firstResult.entry.payloadJson = '{}';
    firstResult.entry.timestampMs = -999;
    firstResult.entry.payloadHash = '0'.repeat(64);
    firstResult.entry.entryHash = 'f'.repeat(64);

    assert.deepEqual(await chain.entries(), [expectedFirst]);

    // Equal timestamps are explicitly permitted.
    const secondPayload = JSON.stringify({
      amount: 75,
      reference: 'second',
    });

    const secondResult = await append({
      eventId: 'event-2',
      actor: 'auditor',
      action: 'UPDATE',
      payloadJson: secondPayload,
      timestampMs: 10,
    });

    assert.equal(secondResult.ok, true);

    const expectedSecond = makeAuditEntry(
      2,
      expectedFirst.entryHash,
      'event-2',
      'auditor',
      'UPDATE',
      secondPayload,
      10
    );

    assert.deepEqual(secondResult.entry, expectedSecond);

    // Append a third entry with a later timestamp.
    const thirdPayload = JSON.stringify({ status: 'complete' });

    const thirdResult = await append({
      eventId: 'event-3',
      actor: 'system',
      action: 'COMPLETE',
      payloadJson: thirdPayload,
      timestampMs: 11,
    });

    assert.equal(thirdResult.ok, true);

    const expectedThird = makeAuditEntry(
      3,
      expectedSecond.entryHash,
      'event-3',
      'system',
      'COMPLETE',
      thirdPayload,
      11
    );

    assert.deepEqual(thirdResult.entry, expectedThird);

    const pristineEntries = [
      expectedFirst,
      expectedSecond,
      expectedThird,
    ];

    assert.deepEqual(await chain.entries(), pristineEntries);

    // Invalid appends must not mutate the chain.
    const invalidAppendCases = [
      { eventId: 10 },
      { actor: 10 },
      { action: 10 },
      { payloadJson: 10 },
      { eventId: '' },
      { actor: '' },
      { action: '' },
      { timestampMs: '12' },
      { timestampMs: NaN },
      { timestampMs: Infinity },
      { timestampMs: -Infinity },
    ];

    for (let index = 0; index < invalidAppendCases.length; index += 1) {
      const before = await chain.entries();

      assertRejected(
        await append({
          eventId: `invalid-${index}`,
          ...invalidAppendCases[index],
        })
      );

      assert.deepEqual(await chain.entries(), before);
    }

    // A malformed attempt must not reserve its otherwise valid event ID.
    const failedReservation = await append({
      eventId: 'recover-after-failure',
      actor: '',
      timestampMs: 12,
    });

    assertRejected(failedReservation);

    const recovered = await append({
      eventId: 'recover-after-failure',
      actor: 'operator',
      action: 'RECOVER',
      payloadJson: '{}',
      timestampMs: 12,
    });

    assert.equal(recovered.ok, true);
    assert.equal(recovered.entry.seq, 4);

    // Duplicate event IDs have their specified rejection reason.
    const beforeDuplicate = await chain.entries();

    const duplicateResult = await append({
      eventId: 'event-1',
      actor: 'operator',
      action: 'DUPLICATE',
      payloadJson: '{}',
      timestampMs: 13,
    });

    assertRejected(duplicateResult);
    assert.equal(duplicateResult.reason, 'DUPLICATE_EVENT');
    assert.deepEqual(await chain.entries(), beforeDuplicate);

    // Clock regression has its specified rejection reason.
    const beforeRegression = await chain.entries();

    const regressionResult = await append({
      eventId: 'event-regression',
      actor: 'operator',
      action: 'REGRESSION',
      payloadJson: '{}',
      timestampMs: 11,
    });

    assertRejected(regressionResult);
    assert.equal(regressionResult.reason, 'CLOCK_REGRESSION');
    assert.deepEqual(await chain.entries(), beforeRegression);

    // A further valid append must continue from the unchanged sequence.
    const afterFailures = await append({
      eventId: 'event-5',
      actor: 'operator',
      action: 'AFTER_FAILURES',
      payloadJson: '{}',
      timestampMs: 13,
    });

    assert.equal(afterFailures.ok, true);
    assert.equal(afterFailures.entry.seq, 5);
    assert.equal(afterFailures.entry.prevHash, recovered.entry.entryHash);

    // entries() must deep-copy its array and every entry object.
    const copiedEntries = await chain.entries();
    const expectedInternalEntries = cloneEntries(copiedEntries);

    copiedEntries.reverse();
    copiedEntries[0].eventId = 'mutated-first';
    copiedEntries[0].payloadJson = '{"tampered":true}';
    copiedEntries[0].payloadHash = '1'.repeat(64);
    copiedEntries[0].entryHash = '2'.repeat(64);
    copiedEntries.push({ seq: 999 });

    assert.deepEqual(await chain.entries(), expectedInternalEntries);

    const futureEntry = await append({
      eventId: 'event-after-copy-mutation',
      actor: 'auditor',
      action: 'CHECK',
      payloadJson: '{}',
      timestampMs: 14,
    });

    assert.equal(futureEntry.ok, true);
    assert.equal(futureEntry.entry.seq, 6);
    assert.equal(
      futureEntry.entry.prevHash,
      expectedInternalEntries[expectedInternalEntries.length - 1].entryHash
    );

    // Valid entries must verify, including defensive copies.
    const validCandidate = await chain.entries();

    assert.deepEqual(await chain.verifyChain(validCandidate), {
      valid: true,
      length: validCandidate.length,
    });

    assert.deepEqual(await chain.verifyChain([]), {
      valid: true,
      length: 0,
    });

    await assertInvalidVerification(null, -1, 'Non-array candidate');
    await assertInvalidVerification(undefined, -1, 'Undefined candidate');
    await assertInvalidVerification({}, -1, 'Object candidate');

    // Each malformed field must be caught at its first failing index.
    const tamperCases = [
      {
        name: 'null entry',
        index: 0,
        mutate: (entries) => {
          entries[0] = null;
        },
      },
      {
        name: 'primitive entry',
        index: 0,
        mutate: (entries) => {
          entries[0] = 42;
        },
      },
      {
        name: 'incorrect first sequence',
        index: 0,
        mutate: (entries) => {
          entries[0].seq = 2;
        },
      },
      {
        name: 'incorrect previous hash',
        index: 0,
        mutate: (entries) => {
          entries[0].prevHash = 'f'.repeat(64);
        },
      },
      {
        name: 'non-finite timestamp',
        index: 0,
        mutate: (entries) => {
          entries[0].timestampMs = NaN;
        },
      },
      {
        name: 'invalid payload hash',
        index: 0,
        mutate: (entries) => {
          entries[0].payloadHash = '0'.repeat(64);
        },
      },
      {
        name: 'invalid entry hash',
        index: 0,
        mutate: (entries) => {
          entries[0].entryHash = '0'.repeat(64);
        },
      },
      {
        name: 'payload tampering',
        index: 0,
        mutate: (entries) => {
          entries[0].payloadJson = '{"changed":true}';
        },
      },
      {
        name: 'actor tampering',
        index: 0,
        mutate: (entries) => {
          entries[0].actor = 'changed-actor';
        },
      },
      {
        name: 'action tampering',
        index: 0,
        mutate: (entries) => {
          entries[0].action = 'CHANGED';
        },
      },
      {
        name: 'event ID tampering',
        index: 0,
        mutate: (entries) => {
          entries[0].eventId = 'changed-event';
        },
      },
      {
        name: 'broken second sequence',
        index: 1,
        mutate: (entries) => {
          entries[1].seq = 99;
        },
      },
      {
        name: 'broken second previous hash',
        index: 1,
        mutate: (entries) => {
          entries[1].prevHash = 'f'.repeat(64);
        },
      },
      {
        name: 'non-finite second timestamp',
        index: 1,
        mutate: (entries) => {
          entries[1].timestampMs = Infinity;
        },
      },
      {
        name: 'timestamp regression',
        index: 1,
        mutate: (entries) => {
          entries[1].timestampMs = entries[0].timestampMs - 1;
        },
      },
      {
        name: 'duplicate candidate event ID',
        index: 1,
        mutate: (entries) => {
          entries[1].eventId = entries[0].eventId;

          entries[1].payloadHash = sha256(entries[1].payloadJson);

          entries[1].entryHash = sha256(
            `${entries[1].seq}|${entries[1].prevHash}|${entries[1].eventId}|${entries[1].actor}|${entries[1].action}|${entries[1].timestampMs}|${entries[1].payloadHash}`
          );
        },
      },
      {
        name: 'second payload tampering',
        index: 1,
        mutate: (entries) => {
          entries[1].payloadJson = '{"altered":true}';
        },
      },
      {
        name: 'second payload hash tampering',
        index: 1,
        mutate: (entries) => {
          entries[1].payloadHash = 'f'.repeat(64);
        },
      },
      {
        name: 'second entry hash tampering',
        index: 1,
        mutate: (entries) => {
          entries[1].entryHash = 'f'.repeat(64);
        },
      },
    ];

    const verificationSource = await chain.entries();

    for (const testCase of tamperCases) {
      const candidate = cloneEntries(verificationSource);
      testCase.mutate(candidate);

      await assertInvalidVerification(
        candidate,
        testCase.index,
        testCase.name
      );
    }

    // A candidate chain built against another genesis must not verify here.
    const otherGenesis = 'b'.repeat(64);
    const otherChain = await createAuditChain({
      genesisHash: otherGenesis,
    });

    const otherAppend = await otherChain.append({
      eventId: 'other-event',
      actor: 'other-actor',
      action: 'OTHER',
      payloadJson: '{}',
      timestampMs: 1,
    });

    assert.equal(otherAppend.ok, true);

    await assertInvalidVerification(
      await otherChain.entries(),
      0,
      'Genesis mismatch'
    );

    // Verification must operate on the candidate, not merely compare
    // its length or identity with this chain's internal entries.
    const independentCandidate = await createAuditChain({
      genesisHash,
    });

    await independentCandidate.append({
      eventId: 'independent-1',
      actor: 'independent',
      action: 'CREATE',
      payloadJson: '{"id":1}',
      timestampMs: 1,
    });

    await independentCandidate.append({
      eventId: 'independent-2',
      actor: 'independent',
      action: 'UPDATE',
      payloadJson: '{"id":2}',
      timestampMs: 1,
    });

    const independentEntries = await independentCandidate.entries();

    assert.deepEqual(
      await chain.verifyChain(independentEntries),
      {
        valid: true,
        length: 2,
      }
    );
  },

  D3_HIERARCHICAL_QUOTA_BUCKET: async (createQuotaLimiter) => {
    assert.equal(typeof createQuotaLimiter, 'function');

    // Default cost is 1.
    let now = 0;

    const defaultLimiter = await createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 1,
      userCapacity: 2,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const defaultCostResult = await defaultLimiter.consume({
      tenantId: 'default-tenant',
      userId: 'default-user',
    });

    assertAllowed(defaultCostResult);
    assert.equal(defaultCostResult.userRemaining, 1);
    assert.equal(defaultCostResult.tenantRemaining, 2);

    // Invalid costs must not debit either level.
    const invalidCostLimiter = await createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 1,
      userCapacity: 3,
      userRefillPerSec: 1,
      nowMs: () => now,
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
      null,
    ];

    for (const cost of invalidCosts) {
      const result = await invalidCostLimiter.consume({
        tenantId: 'invalid-tenant',
        userId: 'invalid-user',
        cost,
      });

      assertDenied(result, 'INVALID_COST');
    }

    const afterInvalidCosts = await invalidCostLimiter.consume({
      tenantId: 'invalid-tenant',
      userId: 'invalid-user',
      cost: 3,
    });

    assertAllowed(afterInvalidCosts);
    assert.equal(afterInvalidCosts.userRemaining, 0);
    assert.equal(afterInvalidCosts.tenantRemaining, 0);

    // Continuous refill must be independent at each level and capped.
    now = 0;

    const continuousLimiter = await createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 2,
      userCapacity: 3,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const initialUse = await continuousLimiter.consume({
      tenantId: 'continuous-tenant',
      userId: 'continuous-user',
      cost: 2,
    });

    assertAllowed(initialUse);
    assert.equal(initialUse.userRemaining, 1);
    assert.equal(initialUse.tenantRemaining, 3);

    now = 500;

    const halfSecondRefill = await continuousLimiter.consume({
      tenantId: 'continuous-tenant',
      userId: 'continuous-user',
      cost: 1,
    });

    assertAllowed(halfSecondRefill);
    assert.equal(halfSecondRefill.userRemaining, 0.5);
    assert.equal(halfSecondRefill.tenantRemaining, 3);

    now = 1500;

    const cappedRefill = await continuousLimiter.consume({
      tenantId: 'continuous-tenant',
      userId: 'continuous-user',
      cost: 1,
    });

    assertAllowed(cappedRefill);
    assert.equal(cappedRefill.userRemaining, 0.5);
    assert.equal(cappedRefill.tenantRemaining, 4);

    // User quota must be checked before tenant quota.
    // When both are empty, the result must be USER_QUOTA.
    now = 0;

    const priorityLimiter = await createQuotaLimiter({
      tenantCapacity: 1,
      tenantRefillPerSec: 1,
      userCapacity: 1,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const priorityFirst = await priorityLimiter.consume({
      tenantId: 'priority-tenant',
      userId: 'priority-user',
      cost: 1,
    });

    assertAllowed(priorityFirst);
    assert.equal(priorityFirst.userRemaining, 0);
    assert.equal(priorityFirst.tenantRemaining, 0);

    const bothEmpty = await priorityLimiter.consume({
      tenantId: 'priority-tenant',
      userId: 'priority-user',
      cost: 1,
    });

    assertDenied(bothEmpty, 'USER_QUOTA');
    assert.equal(bothEmpty.retryAfterMs, 1000);

    // A user-level denial must not debit the tenant bucket.
    now = 0;

    const userAtomicLimiter = await createQuotaLimiter({
      tenantCapacity: 5,
      tenantRefillPerSec: 1,
      userCapacity: 1,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const consumeUserA = await userAtomicLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'user-a',
      cost: 1,
    });

    assertAllowed(consumeUserA);
    assert.equal(consumeUserA.userRemaining, 0);
    assert.equal(consumeUserA.tenantRemaining, 4);

    const userQuotaFailure = await userAtomicLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'user-a',
      cost: 1,
    });

    assertDenied(userQuotaFailure, 'USER_QUOTA');
    assert.equal(userQuotaFailure.retryAfterMs, 1000);

    // If the denied user call incorrectly debited the tenant bucket,
    // this independent user's remaining tenant quota would be lower.
    const userBConsumption = await userAtomicLimiter.consume({
      tenantId: 'atomic-tenant',
      userId: 'user-b',
      cost: 1,
    });

    assertAllowed(userBConsumption);
    assert.equal(userBConsumption.userRemaining, 0);
    assert.equal(userBConsumption.tenantRemaining, 3);

    // Exact user retry calculation and retry-boundary success.
    now = 0;

    const userRetryLimiter = await createQuotaLimiter({
      tenantCapacity: 3,
      tenantRefillPerSec: 2,
      userCapacity: 1,
      userRefillPerSec: 4,
      nowMs: () => now,
    });

    const consumeForUserRetry = await userRetryLimiter.consume({
      tenantId: 'retry-tenant',
      userId: 'retry-user',
      cost: 1,
    });

    assertAllowed(consumeForUserRetry);

    const userRetryDenied = await userRetryLimiter.consume({
      tenantId: 'retry-tenant',
      userId: 'retry-user',
      cost: 1,
    });

    assertDenied(userRetryDenied, 'USER_QUOTA');
    assert.equal(userRetryDenied.retryAfterMs, 250);

    now += userRetryDenied.retryAfterMs;

    const userRetrySuccess = await userRetryLimiter.consume({
      tenantId: 'retry-tenant',
      userId: 'retry-user',
      cost: 1,
    });

    assertAllowed(userRetrySuccess);
    assert.equal(userRetrySuccess.userRemaining, 0);
    assert.equal(userRetrySuccess.tenantRemaining, 1.5);

    // A tenant-level denial must not debit the user's bucket.
    now = 0;

    const tenantAtomicLimiter = await createQuotaLimiter({
      tenantCapacity: 1,
      tenantRefillPerSec: 2,
      userCapacity: 5,
      userRefillPerSec: 4,
      nowMs: () => now,
    });

    const drainTenant = await tenantAtomicLimiter.consume({
      tenantId: 'tenant-atomic',
      userId: 'drain-user',
      cost: 1,
    });

    assertAllowed(drainTenant);
    assert.equal(drainTenant.tenantRemaining, 0);

    const tenantQuotaDenied = await tenantAtomicLimiter.consume({
      tenantId: 'tenant-atomic',
      userId: 'protected-user',
      cost: 1,
    });

    assertDenied(tenantQuotaDenied, 'TENANT_QUOTA');
    assert.equal(tenantQuotaDenied.retryAfterMs, 500);

    now += tenantQuotaDenied.retryAfterMs;

    const tenantRetrySuccess = await tenantAtomicLimiter.consume({
      tenantId: 'tenant-atomic',
      userId: 'protected-user',
      cost: 1,
    });

    assertAllowed(tenantRetrySuccess);

    // The failed tenant-level attempt must not have consumed user tokens.
    assert.equal(tenantRetrySuccess.userRemaining, 4);
    assert.equal(tenantRetrySuccess.tenantRemaining, 0);

    // Refill rates and tenant/user state must remain independent.
    now = 0;

    const independentLimiter = await createQuotaLimiter({
      tenantCapacity: 4,
      tenantRefillPerSec: 1,
      userCapacity: 2,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const tenantOne = await independentLimiter.consume({
      tenantId: 'tenant-one',
      userId: 'shared-user',
      cost: 2,
    });

    assertAllowed(tenantOne);
    assert.equal(tenantOne.userRemaining, 0);
    assert.equal(tenantOne.tenantRemaining, 2);

    // The same user ID in another tenant has a new full user bucket.
    const tenantTwo = await independentLimiter.consume({
      tenantId: 'tenant-two',
      userId: 'shared-user',
      cost: 1,
    });

    assertAllowed(tenantTwo);
    assert.equal(tenantTwo.userRemaining, 1);
    assert.equal(tenantTwo.tenantRemaining, 3);

    // Another user in tenant one shares its tenant bucket but not its
    // individual user bucket.
    const otherUserSameTenant = await independentLimiter.consume({
      tenantId: 'tenant-one',
      userId: 'other-user',
      cost: 1,
    });

    assertAllowed(otherUserSameTenant);
    assert.equal(otherUserSameTenant.userRemaining, 1);
    assert.equal(otherUserSameTenant.tenantRemaining, 1);

    // Limiter instances must not share bucket state.
    const secondInstance = await createQuotaLimiter({
      tenantCapacity: 4,
      tenantRefillPerSec: 1,
      userCapacity: 2,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const isolatedInstanceResult = await secondInstance.consume({
      tenantId: 'tenant-one',
      userId: 'shared-user',
      cost: 2,
    });

    assertAllowed(isolatedInstanceResult);
    assert.equal(isolatedInstanceResult.userRemaining, 0);
    assert.equal(isolatedInstanceResult.tenantRemaining, 2);

    // Moving the clock backwards must not reduce existing tokens.
    now = 1000;

    const backwardsLimiter = await createQuotaLimiter({
      tenantCapacity: 2,
      tenantRefillPerSec: 1,
      userCapacity: 2,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const beforeBackwardsClock = await backwardsLimiter.consume({
      tenantId: 'backwards-tenant',
      userId: 'backwards-user',
      cost: 1,
    });

    assertAllowed(beforeBackwardsClock);
    assert.equal(beforeBackwardsClock.userRemaining, 1);
    assert.equal(beforeBackwardsClock.tenantRemaining, 1);

    now = 0;

    const atBackwardsClock = await backwardsLimiter.consume({
      tenantId: 'backwards-tenant',
      userId: 'backwards-user',
      cost: 1,
    });

    assertAllowed(atBackwardsClock);
    assert.equal(atBackwardsClock.userRemaining, 0);
    assert.equal(atBackwardsClock.tenantRemaining, 0);

    // A cost above capacity remains a denial with positive retry time
    // or Infinity; it must never be granted.
    now = 0;

    const overCapacityLimiter = await createQuotaLimiter({
      tenantCapacity: 4,
      tenantRefillPerSec: 1,
      userCapacity: 1,
      userRefillPerSec: 1,
      nowMs: () => now,
    });

    const overCapacityResult = await overCapacityLimiter.consume({
      tenantId: 'over-capacity-tenant',
      userId: 'over-capacity-user',
      cost: 2,
    });

    assertDenied(overCapacityResult, 'USER_QUOTA');
    assert.ok(
      overCapacityResult.retryAfterMs > 0,
      'Retry time for a cost above capacity must be positive or Infinity'
    );

    // A valid cost at or below capacity must be allowed after the
    // reported retry delay when there are no intervening debits.
    now = 0;

    const retryBoundaryLimiter = await createQuotaLimiter({
      tenantCapacity: 2,
      tenantRefillPerSec: 2,
      userCapacity: 2,
      userRefillPerSec: 2,
      nowMs: () => now,
    });

    const drainBoth = await retryBoundaryLimiter.consume({
      tenantId: 'boundary-tenant',
      userId: 'boundary-user',
      cost: 2,
    });

    assertAllowed(drainBoth);

    const boundaryDenied = await retryBoundaryLimiter.consume({
      tenantId: 'boundary-tenant',
      userId: 'boundary-user',
      cost: 1,
    });

    assertDenied(boundaryDenied, 'USER_QUOTA');
    assert.equal(boundaryDenied.retryAfterMs, 500);

    now += boundaryDenied.retryAfterMs;

    const boundaryAllowed = await retryBoundaryLimiter.consume({
      tenantId: 'boundary-tenant',
      userId: 'boundary-user',
      cost: 1,
    });

    assertAllowed(boundaryAllowed);
    assert.equal(boundaryAllowed.userRemaining, 0);
    assert.equal(boundaryAllowed.tenantRemaining, 0);
  },
};
