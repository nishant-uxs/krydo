/**
 * Concurrent Firestore read load if Firebase admin is configured; else reports skip.
 */
import "dotenv/config";
import { performance } from "node:perf_hooks";
import { writeFileSync } from "node:fs";

const CONC = Number(process.env.BENCH_CONC || 8);
const PER = Number(process.env.BENCH_PER || 10);

function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const p = (q: number) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))];
  return { mean: +mean.toFixed(2), p50: +p(0.5).toFixed(2), p95: +p(0.95).toFixed(2), p99: +p(0.99).toFixed(2) };
}

async function main() {
  let admin: any;
  try {
    admin = await import("firebase-admin");
  } catch {
    const out = { status: "firebase-admin missing" };
    writeFileSync("script/bench-firestore-load-results.json", JSON.stringify(out, null, 2));
    console.log(JSON.stringify(out));
    return;
  }

  if (!admin.apps.length) {
    try {
      if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        admin.initializeApp({ credential: admin.credential.cert(sa) });
      } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        admin.initializeApp({ credential: admin.credential.applicationDefault() });
      } else {
        const out = {
          status: "skipped",
          reason: "No FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS",
        };
        writeFileSync("script/bench-firestore-load-results.json", JSON.stringify(out, null, 2));
        console.log(JSON.stringify(out, null, 2));
        return;
      }
    } catch (e: any) {
      const out = { status: "init_failed", error: String(e.message || e) };
      writeFileSync("script/bench-firestore-load-results.json", JSON.stringify(out, null, 2));
      console.log(JSON.stringify(out, null, 2));
      return;
    }
  }

  const db = admin.firestore();
  const collection = process.env.FIRESTORE_BENCH_COLLECTION || "credentials";

  async function worker() {
    const xs: number[] = [];
    for (let i = 0; i < PER; i++) {
      const t0 = performance.now();
      await db.collection(collection).limit(5).get();
      xs.push(performance.now() - t0);
    }
    return xs;
  }

  const tAll = performance.now();
  const parts = await Promise.all(Array.from({ length: CONC }, () => worker()));
  const wall = performance.now() - tAll;
  const all = parts.flat().sort((a, b) => a - b);
  const out = {
    status: "ok",
    concurrency: CONC,
    perWorker: PER,
    totalOps: all.length,
    wallMs: +wall.toFixed(2),
    throughputOpsPerSec: +(all.length / (wall / 1000)).toFixed(2),
    latencyMs: stats(all),
    collection,
  };
  writeFileSync("script/bench-firestore-load-results.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
