/**
 * Brooke SUS scorer.
 * Accepts either our template (columns q1..q10) or a Google Forms CSV export
 * (columns titled "Q1. ...", "Q2. ...").
 * Odd items: (v - 1); even items: (5 - v); SUS = sum * 2.5.
 *
 *   node report/sus/score-sus.mjs report/sus/results.csv
 */
import { readFileSync } from "node:fs";

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += c;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ""));
}

const path = process.argv[2];
if (!path) {
  console.error("Usage: node report/sus/score-sus.mjs <results.csv>");
  process.exit(1);
}

const [header, ...data] = parseCsv(readFileSync(path, "utf8"));
const qIdx = [];
for (let i = 1; i <= 10; i++) {
  const idx = header.findIndex((h) => new RegExp(`^\\s*q${i}(\\b|\\.)`, "i").test(h));
  if (idx < 0) throw new Error(`missing column for q${i}`);
  qIdx.push(idx);
}
const idCol = header.findIndex((h) => /participant/i.test(h));

const scores = [];
for (const cols of data) {
  const id = idCol >= 0 ? cols[idCol] : cols[0];
  let sum = 0;
  let ok = true;
  for (let i = 0; i < 10; i++) {
    const v = Number(cols[qIdx[i]]);
    if (!(v >= 1 && v <= 5)) {
      ok = false;
      break;
    }
    sum += i % 2 === 0 ? v - 1 : 5 - v;
  }
  if (!ok) {
    console.warn("skip incomplete row", id);
    continue;
  }
  scores.push({ id, sus: sum * 2.5 });
}

if (!scores.length) {
  console.error("No complete rows");
  process.exit(1);
}
const mean = scores.reduce((a, s) => a + s.sus, 0) / scores.length;
const sd = Math.sqrt(
  scores.reduce((a, s) => a + (s.sus - mean) ** 2, 0) / Math.max(1, scores.length - 1),
);
console.log(
  JSON.stringify({ n: scores.length, mean: +mean.toFixed(2), sd: +sd.toFixed(2), scores }, null, 2),
);
