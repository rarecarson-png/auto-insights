import { trainingPair, predict } from "./public/engine.mjs";
import fs from "node:fs";
let seed = 780;
const n = (k) =>
  Math.floor(
    k * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296),
  );
const data = [];
for (let j = 0; j < 1800; j++) {
  const p = {
    now: 0,
    energy: "any",
    rest: 10,
    focus: 50,
    limit: 3,
    days: Array.from({ length: 7 }, () => ({
      start: 540,
      end: 1020,
      cap: 60 + n(4) * 45,
    })),
    tasks: Array.from({ length: 3 + n(9) }, () => ({
      name: "X",
      priority: 1 + n(3),
      due: n(7) * 1440 + 570 + n(490),
      minutes: 30 + 5 * n(38),
      done: 0,
    })),
    blocks: Array.from({ length: n(14) }, () => ({
      kind: "Class",
      name: "Block",
      day: n(7),
      start: 570 + n(210),
      end: 780 + n(200),
    })),
  };
  const pair = trainingPair(p);
  if (pair) data.push(pair);
}
const w = Array(6).fill(0);
for (let epoch = 0; epoch < 50; epoch++)
  for (const [x, y] of data) {
    const err = y - predict(x, w);
    x.forEach((v, i) => (w[i] += (0.025 / (1 + epoch / 5)) * err * v));
  }
console.log({
  training: 1800,
  nonTies: data.length,
  recoveryWins: data.filter((x) => x[1]).length,
  w,
});
fs.writeFileSync(
  "public/model.mjs",
  "export default " + JSON.stringify(w) + ";\n",
);
