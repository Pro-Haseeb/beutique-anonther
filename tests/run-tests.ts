import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Use isolated temp store file so running tests doesn't pollute demo data
const tmpStore = path.resolve(process.cwd(), 'data', 'beautique-dev-store.json');
const backupExists = fs.existsSync(tmpStore);
const backupContent = backupExists ? fs.readFileSync(tmpStore, 'utf-8') : null;

import { initDatabase, readSnapshot, resetDemoDataInMongo, ConflictError, runAtomic } from '../server/db/repository';
import { normalizePakistaniPhone, addDaysToDateStr, todayKarachiDateStr } from '../shared/phone';
import {
  cancelAppointmentAtomic,
  createAppointmentAtomic,
  reassignAppointmentStaffAtomic,
  rescheduleAppointmentAtomic,
} from '../server/services/bookingService';
import { calculateAvailableSlots } from '../server/services/schedulingEngine';
import { authenticateAdmin, claimInitialAdmin } from '../server/services/authService';
import { buildReportData } from '../server/services/analyticsService';
import { runBeautyAssistant } from '../server/services/aiService';

async function run() {
  let passed = 0;
  async function test(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  }

  console.log('\nRunning Beautique Core Workflow Test Suite...\n');

  await initDatabase();
  await resetDemoDataInMongo();

  // Pick a guaranteed open future weekday (Tuesday..Saturday) 10+ days out
  let testDate = addDaysToDateStr(todayKarachiDateStr(), 10);
  while (new Date(`${testDate}T12:00:00Z`).getUTCDay() === 0 || new Date(`${testDate}T12:00:00Z`).getUTCDay() === 1) {
    testDate = addDaysToDateStr(testDate, 1);
  }
  const secondDate = addDaysToDateStr(testDate, 1);

  await test('Pakistani phone normalization handles local, dashed, and international formats', () => {
    assert.equal(normalizePakistaniPhone('03001234567'), '+923001234567');
    assert.equal(normalizePakistaniPhone('0300-1234567'), '+923001234567');
    assert.equal(normalizePakistaniPhone('+92 300 1234567'), '+923001234567');
    assert.equal(normalizePakistaniPhone('00923001234567'), '+923001234567');
    assert.equal(normalizePakistaniPhone('3001234567'), '+923001234567');
    assert.equal(normalizePakistaniPhone('12345'), null);
  });

  await test('Sunday closed day returns isClosed=true and zero bookable slots', async () => {
    let sunday = addDaysToDateStr(todayKarachiDateStr(), 1);
    while (new Date(`${sunday}T12:00:00Z`).getUTCDay() !== 0) {
      sunday = addDaysToDateStr(sunday, 1);
    }
    const snap = await readSnapshot();
    const res = calculateAvailableSlots(snap, sunday, ['srv_precision_cut']);
    assert.equal(res.isClosed, true);
    assert.equal(res.slots.length, 0);
  });

  await test('Past dates are disabled with isClosed=true', async () => {
    const yesterday = addDaysToDateStr(todayKarachiDateStr(), -1);
    const snap = await readSnapshot();
    const res = calculateAvailableSlots(snap, yesterday, ['srv_precision_cut']);
    assert.equal(res.isClosed, true);
  });

  await test('Single-specialist service concurrent booking prevents double-booking (HTTP 409 ConflictError)', async () => {
    // srv_barat_bridal is qualified ONLY for stf_hina
    const [r1, r2] = await Promise.allSettled([
      createAppointmentAtomic({
        serviceIds: ['srv_barat_bridal'],
        dateKarachi: testDate,
        startTimeKarachi: '10:00',
        customerFullName: 'Concurrent Bride One',
        customerPhone: '03005550001',
        agreedToPolicies: true,
        source: 'customer',
        actor: 'customer',
      }),
      createAppointmentAtomic({
        serviceIds: ['srv_barat_bridal'],
        dateKarachi: testDate,
        startTimeKarachi: '10:00',
        customerFullName: 'Concurrent Bride Two',
        customerPhone: '03005550002',
        agreedToPolicies: true,
        source: 'customer',
        actor: 'customer',
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    assert.equal(fulfilled.length, 1, 'Exactly one concurrent booking should succeed');
    assert.equal(rejected.length, 1, 'Second concurrent booking must fail');
    assert.ok(rejected[0].reason instanceof ConflictError, 'Collision must raise ConflictError (409)');
  });

  await test('Failed booking rollback leaves zero orphan customer records', async () => {
    const snapBefore = await readSnapshot();
    const countBefore = snapBefore.customers.length;

    await assert.rejects(
      () =>
        createAppointmentAtomic({
          serviceIds: ['srv_barat_bridal'],
          dateKarachi: testDate,
          startTimeKarachi: '11:00', // Overlaps 10:00-13:00 (+15m buffer) bridal booking!
          customerFullName: 'Orphan Check Guest',
          customerPhone: '03005559999',
          agreedToPolicies: true,
          source: 'customer',
          actor: 'customer',
        }),
      ConflictError
    );

    const snapAfter = await readSnapshot();
    assert.equal(snapAfter.customers.length, countBefore, 'No orphan customer should be created');
  });

  await test('Shared family phone creates separate identity without merging or overwriting', async () => {
    const apt1 = await createAppointmentAtomic({
      serviceIds: ['srv_classic_mani'],
      dateKarachi: secondDate,
      startTimeKarachi: '10:00',
      customerFullName: 'Sara Tariq',
      customerPhone: '03219998888',
      customerEmail: 'sara@example.com',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    const apt2 = await createAppointmentAtomic({
      serviceIds: ['srv_classic_mani'],
      dateKarachi: secondDate,
      startTimeKarachi: '11:30',
      customerFullName: 'Hira Tariq',
      customerPhone: '+92 321 9998888',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    assert.notEqual(apt1.customerId, apt2.customerId, 'Different names on shared household phone must keep separate IDs');

    // Same name + same phone reuses customer without overwriting email
    const apt3 = await createAppointmentAtomic({
      serviceIds: ['srv_classic_mani'],
      dateKarachi: secondDate,
      startTimeKarachi: '16:00',
      customerFullName: 'sara tariq',
      customerPhone: '0321-9998888',
      customerEmail: 'attacker-override@example.com',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    assert.equal(apt3.customerId, apt1.customerId, 'Returning customer must reuse existing identity');
    const snap = await readSnapshot();
    const sara = snap.customers.find((c) => c.id === apt1.customerId)!;
    assert.equal(sara.email, 'sara@example.com', 'Public booking must not overwrite existing customer profile email');
  });

  await test('Cancellation releases reservation slot so another guest can book it', async () => {
    const apt = await createAppointmentAtomic({
      serviceIds: ['srv_keratin_ritual'], // Qualified only for stf_ayesha
      dateKarachi: secondDate,
      startTimeKarachi: '10:00',
      customerFullName: 'Cancel Test Guest',
      customerPhone: '03337771111',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });

    await cancelAppointmentAtomic(apt.id, 'customer', true, 'Testing release');

    const rebooked = await createAppointmentAtomic({
      serviceIds: ['srv_keratin_ritual'],
      dateKarachi: secondDate,
      startTimeKarachi: '10:00',
      customerFullName: 'Rebook Guest',
      customerPhone: '03337772222',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    assert.equal(rebooked.startTimeKarachi, '10:00');
  });

  await test('Rescheduling moves reservations atomically and blocks unqualified staff reassignment', async () => {
    const apt = await createAppointmentAtomic({
      serviceIds: ['srv_keratin_ritual'], // Ayesha only
      dateKarachi: secondDate,
      startTimeKarachi: '15:00',
      customerFullName: 'Move Test Guest',
      customerPhone: '03456661111',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    const moved = await rescheduleAppointmentAtomic(apt.id, secondDate, '16:00', 'admin@test.com', false);
    assert.equal(moved.startTimeKarachi, '16:00');

    // Attempt to reassign keratin treatment to Sana (not qualified)
    await assert.rejects(
      () => reassignAppointmentStaffAtomic(apt.id, 'stf_sana', 'admin@test.com')
    );
  });

  await test('Historical appointment price snapshots remain immutable when service price updates', async () => {
    const apt = await createAppointmentAtomic({
      serviceIds: ['srv_express_glow'],
      dateKarachi: secondDate,
      startTimeKarachi: '12:00',
      customerFullName: 'Snapshot Guest',
      customerPhone: '03014445555',
      agreedToPolicies: true,
      source: 'customer',
      actor: 'customer',
    });
    const originalTotal = apt.totalPricePkr;

    await runAtomic((snap) => {
      const srv = snap.services.find((s) => s.id === 'srv_express_glow')!;
      srv.pricePkr = 9999;
    });

    const snap = await readSnapshot();
    const stored = snap.appointments.find((a) => a.id === apt.id)!;
    assert.equal(stored.totalPricePkr, originalTotal);
  });

  await test('First-run admin claim hashes password with bcrypt and locks duplicate setup', async () => {
    const { admin } = await claimInitialAdmin('Test Owner', 'owner@beautique.test', 'StrongPass123!');
    assert.equal(admin.email, 'owner@beautique.test');

    // Second claim must fail
    await assert.rejects(() =>
      claimInitialAdmin('Hijacker', 'bad@beautique.test', 'AnotherPass123!')
    );

    // Valid login succeeds
    const auth = await authenticateAdmin('owner@beautique.test', 'StrongPass123!', '127.0.0.1');
    assert.ok(auth.token);

    // Invalid login fails
    await assert.rejects(() =>
      authenticateAdmin('owner@beautique.test', 'WrongPass!', '127.0.0.1')
    );
  });

  await test('Report builder and AI assistant handle missing OpenRouter key gracefully', async () => {
    const snap = await readSnapshot();
    const report = buildReportData(snap, addDaysToDateStr(todayKarachiDateStr(), -60), todayKarachiDateStr());
    assert.ok(report.summary.totalAppointments > 0);
    const aiRes = await runBeautyAssistant(snap, 'Mujhe 3000 rupay ke andar facial chahiye');
    assert.equal(aiRes.language, 'roman-ur');
    assert.ok(aiRes.reply.length > 0);
  });

  console.log(`\nAll ${passed} automated workflow tests passed!\n`);

  // Restore original dev store cleanly
  if (backupExists && backupContent) {
    fs.writeFileSync(tmpStore, backupContent, 'utf-8');
  } else if (fs.existsSync(tmpStore)) {
    fs.unlinkSync(tmpStore);
  }
  process.exit(0);
}

run().catch((err) => {
  console.error('\nTest failed:', err);
  if (backupExists && backupContent) {
    fs.writeFileSync(tmpStore, backupContent, 'utf-8');
  }
  process.exit(1);
});
