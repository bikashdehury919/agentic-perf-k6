/**
 * Waits until QuickPizza answers on /ready (max ~60 s). Used by `npm run target:up` and CI.
 * Usage: BASE_URL=http://localhost:3333 tsx scripts/wait-for-target.ts
 */
const baseUrl = (process.env.BASE_URL ?? 'http://localhost:3333').replace(/\/$/, '');
const deadline = Date.now() + 60_000;

async function main(): Promise<void> {
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/ready`);
      if (res.ok) {
        console.log(`QuickPizza is ready at ${baseUrl}`);
        return;
      }
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error(`QuickPizza did not become ready at ${baseUrl} within 60 s. Check: npm run target:logs`);
  process.exit(1);
}

void main();
