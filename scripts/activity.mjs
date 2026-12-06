// Draws activity.svg from the GitHub contribution calendar. Run: GH_TOKEN=... node scripts/activity.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const LOGIN = 'lakshy1';

// days: [{date, count}] oldest first. A day with no work yet today does not break the streak.
export function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.count ? run + 1 : 0; longest = Math.max(longest, run); }
  let i = days.length - 1, current = 0;
  if (i >= 0 && !days[i].count) i--;
  for (; i >= 0 && days[i].count; i--) current++;
  return { current, longest };
}

const day = (...counts) => counts.map((count) => ({ count }));
assert.deepEqual(streaks(day(1, 1, 0, 1, 1, 1)), { current: 3, longest: 3 });
assert.deepEqual(streaks(day(1, 1, 1, 0, 1, 0)), { current: 1, longest: 3 });
assert.deepEqual(streaks(day(1, 0, 0)), { current: 0, longest: 1 });
assert.deepEqual(streaks([]), { current: 0, longest: 0 });

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { authorization: `bearer ${process.env.GH_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    query: `{ user(login:"${LOGIN}"){ contributionsCollection{ contributionCalendar{
      totalContributions weeks{ contributionDays{ date contributionCount } } } } } }`,
  }),
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(json.errors ?? json)}`);

const cal = json.data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
const { current, longest } = streaks(weeks.flat());

// Colour steps come from quartiles, so one very busy day does not flatten the rest.
const busy = weeks.flat().map((d) => d.count).filter(Boolean).sort((a, b) => a - b);
const cuts = [0.25, 0.5, 0.75].map((q) => busy[Math.floor(q * busy.length)] ?? Infinity);
const FILL = ['#1B1D24', '#10305F', '#1550A8', '#2A7FE8', '#6FD0FF'];
const level = (n) => (n ? 1 + cuts.filter((c) => n > c).length : 0);

const X0 = 72, Y0 = 236, STEP = 20;
const cells = weeks.map((week, w) => {
  const rects = week.map((d) => {
    const y = Y0 + new Date(d.date).getUTCDay() * STEP;
    return `<rect x="${X0 + w * STEP}" y="${y}" width="16" height="16" rx="4" fill="${FILL[level(d.count)]}"><title>${d.date}: ${d.count}</title></rect>`;
  }).join('');
  return `<g class="wk" style="animation-delay:${w * 18}ms">${rects}</g>`;
}).join('\n    ');

const stat = (x, value, label) => `
    <text x="${x}" y="160" font-size="64" font-weight="700" letter-spacing="-1.5" fill="#FFFFFF">${value.toLocaleString('en-US')}</text>
    <text x="${x + 2}" y="196" font-size="22" fill="#BBCCD7">${label}</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 440" role="img" aria-labelledby="t d">
  <title id="t">GitHub activity</title>
  <desc id="d">${current} day streak now, longest streak ${longest} days, ${cal.totalContributions} contributions in the last year.</desc>
  <defs>
    <radialGradient id="glow" cx="12%" cy="100%" r="60%">
      <stop offset="0" stop-color="#1F5BFF" stop-opacity=".4"/>
      <stop offset="1" stop-color="#1F5BFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <style>
    text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
    .wk { animation: in .5s ease-out backwards; }
    @keyframes in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .wk { animation: none; } }
  </style>
  <rect width="1200" height="440" rx="20" fill="#0B0C10"/>
  <rect width="1200" height="440" rx="20" fill="url(#glow)"/>
  <rect x="76" y="62" width="18" height="18" rx="3" fill="#D7E2EA" transform="rotate(45 85 71)"/>
  <text x="112" y="79" font-size="21" font-weight="600" letter-spacing="4" fill="#BBCCD7">ACTIVITY · LAST 12 MONTHS</text>
  <g>${stat(72, current, 'day streak now')}${stat(420, longest, 'longest streak, days')}${stat(768, cal.totalContributions, 'contributions')}
  </g>
  <g>
    ${cells}
  </g>
</svg>
`;

writeFileSync(new URL('../activity.svg', import.meta.url), svg);
console.log(`current ${current}, longest ${longest}, total ${cal.totalContributions}`);
