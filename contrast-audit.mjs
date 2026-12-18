/** WCAG contrast audit over every visible text node on the rendered screens.
 *  Runs in the Playwright browser (setup already completed there) so it
 *  measures the real screens, not the first-run gate. */
const ROUTES = ["library", "intake", "knowledge", "tutor", "settings", "review", "now"];

const AUDIT = `(() => {
  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
  const lum = (rgb) => { const m = rgb.match(/[\\d.]+/g).map(Number); return 0.2126*srgb(m[0]) + 0.7152*srgb(m[1]) + 0.0722*srgb(m[2]); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1,l2), lo = Math.min(l1,l2); return (hi+0.05)/(lo+0.05); };
  const bgOf = (el) => { let n = el; while (n && n !== document.documentElement) { const c = getComputedStyle(n).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; n = n.parentElement; } return getComputedStyle(document.body).backgroundColor || 'rgb(28,17,12)'; };
  const out = [];
  for (const el of document.querySelectorAll('p,span,h1,h2,h3,h4,label,button,a,td,th,li')) {
    const txt = (el.textContent||'').trim();
    if (!txt || txt.length < 2) continue;
    const direct = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (!direct) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.15) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const size = parseFloat(cs.fontSize);
    const weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const cr = ratio(cs.color, bgOf(el));
    if (cr < need) out.push({ text: txt.slice(0, 52), size, weight, need, ratio: Math.round(cr*100)/100, cls: (el.className||'').toString().slice(0,60) });
  }
  return out;
})()`;

const all = {};
for (const route of ROUTES) {
  await tools.playwright.browser_navigate({ url: `http://localhost:5173/index.html#/${route}` });
  await tools.playwright.browser_wait_for({ time: 1.5 });
  const res = await tools.playwright.browser_evaluate({ function: AUDIT });
  const raw = String(res);
  let parsed = [];
  try { parsed = JSON.parse(raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1)); } catch {}
  all[route] = parsed;
  console.log(`${route}: ${parsed.length} low-contrast text node(s)`);
  for (const f of parsed.slice(0, 6)) console.log(`   ${f.ratio}:1 (needs ${f.need}) ${f.size}px w${f.weight} "${f.text}"`);
}
const total = Object.values(all).flat();
console.log(`\n=== TOTAL low-contrast nodes: ${total.length} ===`);
const byRatio = total.filter(t => t.ratio < 3).length;
console.log(`   below 3:1 (fail even large text): ${byRatio}`);
return JSON.stringify(all, null, 1);