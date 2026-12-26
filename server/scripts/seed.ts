import { getDatabaseMode, initDatabase, resetDemoDataInMongo } from '../db/repository';

async function main() {
  const mode = await initDatabase();
  console.log(`[Seed] Connected using mode: ${mode}`);
  await resetDemoDataInMongo();
  console.log(`[Seed] Demonstration data seeded successfully (${getDatabaseMode()}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
