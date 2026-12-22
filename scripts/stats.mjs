// Draws the pictures on my profile that change every day, from what anyone can see on GitHub.
// Usage: GITHUB_TOKEN=... node scripts/stats.mjs <login> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
const [login, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const FONT = 'font-family="Segoe UI,system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif"';

const answer = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}` },
  body: JSON.stringify({
    query: "query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount contributionLevel date weekday}}}}}}",
    variables: { login },
  }),
}).then((r) => r.json());
const calendar = answer.data?.user?.contributionsCollection.contributionCalendar;
if (!calendar) throw new Error(JSON.stringify(answer));
const weeks = calendar.weeks.map((w) => w.contributionDays);
const days = weeks.flat();

// Contributions card
const active = days.filter((d) => d.contributionCount).length;
const best = Math.max(...days.map((d) => d.contributionCount));
const months = new Map();
for (const d of days) months.set(d.date.slice(0, 7), (months.get(d.date.slice(0, 7)) ?? 0) + d.contributionCount);
const bars = [...months].slice(-12);
const top = Math.max(...bars.map(([, n]) => n), 1);
const monthName = (key) => new Date(`${key}-15`).toLocaleString("en", { month: "short" });
const busiest = [...bars].sort((a, b) => b[1] - a[1])[0][0];
writeFileSync(`${out}/contributions.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="410" height="210" viewBox="0 0 410 210" role="img" aria-label="${calendar.totalContributions} contributions in the last year, on ${active} days. Busiest month: ${monthName(busiest)}.">
<style>.b{transform-box:fill-box;transform-origin:50% 100%;animation:b 1s cubic-bezier(.2,.8,.2,1) both}@keyframes b{from{transform:scaleY(0)}}@media (prefers-reduced-motion:reduce){.b{animation:none}}</style>
<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#4fd8f5"/><stop offset="1" stop-color="#2f6bff"/></linearGradient></defs>
<rect x=".75" y=".75" width="408.5" height="208.5" rx="16" fill="#0b1020" stroke="#344562" stroke-width="1.5"/>
<text x="24" y="66" fill="#f3f6ff" ${FONT} font-size="52" font-weight="800" letter-spacing="-1.5">${calendar.totalContributions}</text>
<text x="24" y="94" fill="#b3c2d9" ${FONT} font-size="15.5">contributions in the last year</text>
${[["Active days", active], ["Busiest month", monthName(busiest)], ["Best day", best]].map(([label, value], i) => `<text x="232" y="${40 + i * 27}" fill="#b3c2d9" ${FONT} font-size="15.5">${label}</text><text x="386" y="${40 + i * 27}" text-anchor="end" fill="#f3f6ff" ${FONT} font-size="15.5" font-weight="700">${value}</text>`).join("\n")}
${bars.map(([key, n], i) => {
  const h = n ? Math.max((n / top) * 62, 4) : 2;
  const x = 24 + i * 30.6;
  return `<rect class="b" style="animation-delay:${(i * 0.06).toFixed(2)}s" x="${x.toFixed(1)}" y="${(178 - h).toFixed(1)}" width="24" height="${h.toFixed(1)}" rx="${Math.min(h / 2, 5).toFixed(1)}" fill="${n ? "url(#g)" : "#24324f"}"/><text x="${(x + 12).toFixed(1)}" y="196" text-anchor="middle" fill="#9fb0cc" ${FONT} font-size="11.5">${monthName(key)}</text>`;
}).join("\n")}
</svg>
`);

// The snake walks down one week and up the next, and eats every square it passes.
const CELL = 17;
const LEFT = 30;
const TOP = 26;
const COLORS = { NONE: "#1a2540", FIRST_QUARTILE: "#1f4fae", SECOND_QUARTILE: "#2f6bff", THIRD_QUARTILE: "#38b2f0", FOURTH_QUARTILE: "#7ef0ff" };
const centre = (week, weekday) => [LEFT + week * CELL + 6.5, TOP + weekday * CELL + 6.5];
const route = weeks.flatMap((_, w) => Array.from({ length: 7 }, (_, i) => [w, w % 2 ? 6 - i : i]));
const path = [[LEFT - 14, TOP + 6.5], ...route.map(([w, d]) => centre(w, d)), [LEFT + weeks.length * CELL + 14, centre(0, route.at(-1)[1])[1]]];
const lengths = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
const whole = lengths.reduce((a, b) => a + b);
const WALK = 0.93; // the rest of the loop is for the squares to grow back
const SECONDS = 42;
let walked = 0;
const eatenAt = new Map(route.map(([w, d], i) => [`${w}-${d}`, ((walked += lengths[i]) / whole) * WALK]));
const cells = weeks.map((week, w) => week.map((d) => {
  const [x, y] = [LEFT + w * CELL, TOP + d.weekday * CELL];
  const at = eatenAt.get(`${w}-${d.weekday}`);
  const eaten = d.contributionCount
    ? `<animate attributeName="fill" dur="${SECONDS}s" repeatCount="indefinite" calcMode="discrete" keyTimes="0;${at.toFixed(4)};0.97" values="${COLORS[d.contributionLevel]};${COLORS.NONE};${COLORS[d.contributionLevel]}"/>`
    : "";
  return `<rect x="${x}" y="${y}" width="13" height="13" rx="3.5" fill="${COLORS[d.contributionLevel]}">${eaten}</rect>`;
}).join("")).join("\n");
const line = `M${path.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}`;
const LINKS = 9;
const body = Array.from({ length: LINKS }, (_, i) => {
  const k = LINKS - 1 - i; // the head is drawn last, on top
  const size = 15 - k * 0.9;
  const late = (k * 11 / whole) * WALK * SECONDS;
  const shape = `<rect x="${(-size / 2).toFixed(1)}" y="${(-size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${(size / 2.6).toFixed(1)}" fill="${k ? "#3ee6a8" : "#8dffd4"}" fill-opacity="${(1 - k * 0.07).toFixed(2)}"/>${k ? "" : '<circle cx="2.500" cy="-3" r="1.700" fill="#0b1020"/><circle cx="2.500" cy="3" r="1.700" fill="#0b1020"/>'}`;
  return `<g opacity="0">${shape}<animateMotion dur="${SECONDS}s" begin="${late.toFixed(2)}s" repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${WALK};1" path="${line}"/><animate attributeName="opacity" dur="${SECONDS}s" begin="${late.toFixed(2)}s" repeatCount="indefinite" calcMode="discrete" keyTimes="0;${WALK}" values="1;0"/></g>`;
}).join("\n");
const width = LEFT * 2 + weeks.length * CELL - 4;
writeFileSync(`${out}/snake.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 170" role="img" aria-label="A snake eats the squares of my contribution calendar, one week after another.">
<rect x=".75" y=".75" width="${width - 1.5}" height="168.500" rx="16" fill="#0b1020" stroke="#344562" stroke-width="1.5"/>
${cells}
${body}
</svg>
`);

// Pull Shark, with the level GitHub shows. When GitHub can't be read today, yesterday's picture stays.
try {
  const page = await fetch(`https://github.com/${login}?tab=achievements`).then((r) => r.text());
  const card = /alt="Achievement: Pull Shark"[\s\S]{0,1500}/.exec(page)?.[0];
  if (!card) throw new Error("Pull Shark is not on the page");
  const level = /achievement-tier-label[^>]*>\s*(x\d)/.exec(card)?.[1] ?? "";
  const art = await fetch("https://github.githubassets.com/images/modules/profile/achievements/pull-shark-default.png");
  if (!art.ok) throw new Error(`badge picture: ${art.status}`);
  const picture = Buffer.from(await art.arrayBuffer()).toString("base64");
  const merged = { "": 2, x2: 16, x3: 128, x4: 1024 }[level];
  writeFileSync(`${out}/pull-shark.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="256" viewBox="0 0 200 256" role="img" aria-label="GitHub achievement: Pull Shark ${level}, for ${merged} or more merged pull requests.">
<style>.m{animation:m 5s ease-in-out infinite}@keyframes m{50%{transform:translateY(-5px)}}@media (prefers-reduced-motion:reduce){.m{animation:none}}</style>
<defs><radialGradient id="l" cx=".5" cy=".3" r=".6"><stop stop-color="#3ee6a8" stop-opacity=".25"/><stop offset="1" stop-color="#3ee6a8" stop-opacity="0"/></radialGradient></defs>
<rect x=".75" y=".75" width="198.500" height="254.500" rx="16" fill="#0b1020" stroke="#344562" stroke-width="1.5"/><rect width="200" height="256" rx="16" fill="url(#l)"/>
<g class="m"><image x="39" y="14" width="122" height="122" href="data:image/png;base64,${picture}"/>${level && `<rect x="122" y="106" width="38" height="24" rx="12" fill="#f0b27a"/><text x="141" y="123" text-anchor="middle" fill="#3b1f07" ${FONT} font-size="14.500" font-weight="800">${level}</text>`}</g>
<text x="100" y="162" text-anchor="middle" fill="#3ee6a8" ${FONT} font-size="13" font-weight="600">GitHub achievement</text><text x="100" y="186" text-anchor="middle" fill="#f3f6ff" ${FONT} font-size="19" font-weight="750">Pull Shark</text>
<text x="100" y="210" text-anchor="middle" fill="#b3c2d9" ${FONT} font-size="13.500">${merged} or more pull</text><text x="100" y="229" text-anchor="middle" fill="#b3c2d9" ${FONT} font-size="13.500">requests merged</text></svg>
`);
} catch (error) {
  console.log(`::warning::Pull Shark picture not updated: ${error.message}`);
}
console.log(calendar.totalContributions, "contributions,", active, "active days");
