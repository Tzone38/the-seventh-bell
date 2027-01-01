/**
 * Plays the whole demo in a real browser, title screen to end screen, and fails on any console error.
 * Needs Playwright and a running dev server (npm run dev).
 *   node scripts/playthrough.cjs [--preset low|medium|high] [--phone] [--shots <dir>] [--url http://localhost:5173/]
 * Walking uses held keys; menus, dialogue and timed hits go through the same buttons and keys a player uses.
 */
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] ?? true; };
const PHONE = process.argv.includes('--phone');
const preset = arg('preset', 'low');
const shots = arg('shots', null);
const t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);

/** Runs inside the page: presses whatever button the current screen is waiting on. */
function autoplayer() {
  const bot = (window.__bot = { results: [], lines: 0, actions: 0, battles: 0 });
  const vis = (e) => e && !e.classList.contains('hidden') && e.offsetParent !== null;
  let lastRing = '', lastCmd = 0, lastResult = null;
  const key = (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  setInterval(() => {
    const q = (s) => document.querySelector(s);
    const modal = q('.battle-root .result-modal');
    if (modal && modal !== lastResult) {
      lastResult = modal;
      bot.results.push(modal.querySelector('h2').textContent);
      setTimeout(() => (q('#btn-retry') ?? q('#btn-leave'))?.click(), 1200);
      return;
    }
    if (modal) return;
    const ov = q('#timing-overlay');
    if (ov && !ov.classList.contains('hidden')) {
      const s = parseFloat((q('#timing-shrink-ring').style.transform.match(/[\d.]+/) ?? [9])[0]);
      if (s < 1.28 && s > 0.9 && lastRing !== s) { lastRing = s; key(' '); }
      return;
    }
    if (window.__hold) return;
    if (Date.now() - lastCmd < 250) return;
    const rows = [...document.querySelectorAll('.command-panel .skill-row:not([disabled])')];
    if (rows.length) {
      lastCmd = Date.now();
      const low = [...document.querySelectorAll('.bar-fill.hp')].some((b) => parseFloat(b.style.width) < 45);
      const pick = (re) => rows.find((r) => re.test(r.textContent));
      (low && pick(/restores/i) || pick(/RESONANCE ONLY/) || pick(/DUO/) || pick(/guard-break|heavy fire/i) || rows[0]).click();
      return;
    }
    const cmd = q('.cmd-btn');
    if (cmd) {
      lastCmd = Date.now(); bot.actions++;
      const res = q('[data-cmd=resonance]');
      const sp = parseFloat(q('.hero-card.active .bar-fill.sp')?.style.width ?? '0');
      (res ?? (sp > 30 && bot.actions % 2 ? q('[data-cmd=skills]') : q('[data-cmd=attack]'))).click();
      return;
    }
    const next = q('#dlg-next');
    if (vis(next)) { lastCmd = Date.now(); bot.lines++; next.click(); }
  }, 40);
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(PHONE ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } });
  await ctx.addInitScript((g) => localStorage.setItem('the_seventh_bell_settings_v1', JSON.stringify({ graphicsPreset: g, battleSpeed: 2, showFps: true })), preset);
  await ctx.addInitScript(`addEventListener('DOMContentLoaded', ${autoplayer})`);
  const p = await ctx.newPage();
  // --from <file.json> starts from a saved world state instead of a new game
  const from = arg('from', null);
  if (from) await ctx.addInitScript((w) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('the_seventh_bell_autosave_v1', w); } }, require('fs').readFileSync(from, 'utf8'));
  const errs = [];
  let step = 'start';
  p.on('console', (m) => { const t = m.text(); if (['error', 'warning'].includes(m.type()) && !/GPU stall|AudioContext/.test(t)) { errs.push(t); log('CONSOLE', t.slice(0, 200)); } });
  p.on('pageerror', (e) => { errs.push(e.message); log('PAGEERROR', e.message); });

  const info = () => p.evaluate(() => {
    const w = window.__world, s = window.__worldState;
    const open = [...document.querySelectorAll('.dialogue-box,#shop-overlay')].some((e) => !e.classList.contains('hidden'));
    return {
      world: !!document.querySelector('#world-canvas'), battle: !!document.querySelector('.battle-root'), end: !!document.querySelector('#end-modal'),
      open, shop: !document.querySelector('#shop-overlay')?.classList.contains('hidden'), prompt: document.querySelector('#interact-prompt:not(.hidden)')?.textContent.replace(/^E /, '') ?? null,
      x: w?.rowan?.group.position.x, z: w?.rowan?.group.position.z, zone: s?.zone, s, fps: document.querySelector('#fps-readout')?.textContent,
    };
  });
  const snap = async (n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); };
  const until = async (why, fn, ms = 60000) => { const end = Date.now() + ms; for (;;) { const i = await info(); if (fn(i)) return i; if (Date.now() > end) { await snap('stuck'); throw new Error(`stuck: ${why} ${JSON.stringify({ ...i, s: undefined })}`); } await p.waitForTimeout(120); } };
  const calm = () => until('world is calm', (i) => i.world && !i.battle && !i.open && i.x !== undefined, 240000);

  const held = new Set();
  const hold = async (want) => { for (const k of ['a', 'd', 'w', 's', 'Shift']) { if (want.has(k) && !held.has(k)) { await p.keyboard.down(k); held.add(k); } else if (!want.has(k) && held.has(k)) { await p.keyboard.up(k); held.delete(k); } } };
  /** Walk to a spot; if a fight starts on the way, finish it and carry on. */
  async function walk(x, z, r = 0.5) {
    step = `walk ${x},${z}`;
    const end = Date.now() + 120000;
    let px = null, still = 0;
    for (;;) {
      let i = await info();
      // A key pressed while the scene was changing never reached the new one: let go and press again
      const at = `${i.x},${i.z}`;
      still = at === px ? still + 1 : 0; px = at;
      if (still > 12) { await hold(new Set()); still = 0; }
      if (i.battle || i.open || !i.world || i.x === undefined) { await hold(new Set()); if (i.battle) await battle(); i = await calm(); }
      const dx = x - i.x, dz = z - i.z;
      if (Math.hypot(dx, dz) < r) { await hold(new Set()); return; }
      if (Date.now() > end) { await snap('stuck'); throw new Error(`stuck walking to ${x},${z} from ${i.x},${i.z}`); }
      const w = new Set(); if (dx > 0.15) w.add('d'); if (dx < -0.15) w.add('a'); if (dz > 0.15) w.add('s'); if (dz < -0.15) w.add('w');
      if (Math.hypot(dx, dz) > 1.5) w.add('Shift');
      await hold(w); await p.waitForTimeout(40);
    }
  }
  async function battle() {
    log('  fight'); await p.waitForTimeout(1500); await snap('battle_' + Date.now());
    const i = await until('fight ends', (j) => !j.battle, 400000);
    const res = await p.evaluate(() => window.__bot.results);
    log('  fight over:', res.at(-1), '| hp', i.s?.party?.rowan.hp, i.s?.party?.tamsin.hp, 'lv', i.s?.party?.rowan.level);
  }
  async function use(re) {
    step = `use ${re}`;
    await until('prompt ' + re, (i) => re.test(i.prompt ?? ''), 15000);
    await p.keyboard.press('e'); await p.waitForTimeout(350);
  }
  const zone = (z) => until('zone ' + z, (i) => i.zone === z && !i.battle);
  const shopBuy = async () => { await until('shop', (i) => i.shop); await snap('shop'); await p.evaluate(() => document.querySelector('#shop-list button:not([disabled])')?.click()); await p.evaluate(() => document.querySelector('#shop-close').click()); };

  const beat = setInterval(() => info().then((i) => log('  ..', step, JSON.stringify({ ...i, s: undefined }))).catch(() => {}), 20000);
  try {
    await p.goto(arg('url', 'http://localhost:5173/')); await p.waitForSelector('#btn-new-game'); await p.waitForTimeout(800); await snap('title');
    if (from) { await p.click('#btn-continue'); await calm(); } else {
    await p.click('#btn-new-game'); await p.waitForTimeout(2500); await snap('opening'); await calm(); log('opening done'); await snap('town');
    for (const [n, x, z] of [['maren', null], ['tobias', -5.4, 1.5], ['brenna', -3.2, 3.1], ['nora', -0.9, 3.2], ['gideon', 2.95, 1.5], ['sela', 3.9, 3.1], ['edric', 6.1, 1.5], ['osric', 8.2, 2.9]]) { if (x === null || x === undefined) continue; await walk(x, z); await use(/Talk/); await calm(); log('talked to', n); }
    await walk(10.1, 1.6, 0.7); await use(/./); await calm(); log('forest gate locked without Tamsin:', (await info()).zone === 'town');
    await walk(-2.2, 0.3); await use(/./); await zone('interior_shop'); await calm();
    await walk(-1.2, 0.9); await use(/Talk/); await shopBuy(); await calm(); log('side quest:', (await info()).s.questStage);
    await walk(0, 2.3); await use(/./); await zone('town'); await calm();
    await walk(4.8, 0.3); await use(/./); await zone('interior_inn'); await calm(); await snap('inn');
    await walk(-2.4, 1.2); await use(/Talk/); await until('Tamsin joins', (i) => i.s.metTamsin, 120000); await calm(); log('Tamsin joined');
    await walk(0, 2.3); await use(/./); await zone('town'); await calm();
    await walk(10.0, 1.5, 0.6); await use(/./); await zone('forest'); await calm(); log('forest', (await info()).fps); await snap('forest');
    for (const [id, x, z] of [['patrol_moths', -5.2, 1.5], ['patrol_hound', -0.6, 0.6]]) { for (let n = 0; n < 30 && !(await info()).s.defeatedEnemies.includes(id); n++) await walk(x + ((n % 3) - 1) * 0.8, z, 0.4); log('beat', id); }
    await walk(-3.2, -0.6); await use(/Open/); await calm(); log('chest');
    await walk(0.6, -1.5); await use(/./); await zone('hidden_grove'); await calm(); await snap('grove');
    await walk(-2.0, 0.3); await use(/Talk/); await calm(); await walk(2.4, 0.2); await use(/Open/); await calm(); await walk(0, 2.0); await use(/./); await zone('forest'); await calm(); log('hidden area cleared');
    for (const [id, x, z] of [['patrol_mire', 3.4, 1.1], ['patrol_carillon', 7.3, 0.4]]) { for (let n = 0; n < 30 && !(await info()).s.defeatedEnemies.includes(id); n++) await walk(x + ((n % 3) - 1) * 0.8, z, 0.4); log('beat', id); }
    log('belfry key:', (await info()).s.hasBelfryKey);
    }
    await walk(9.3, 1.3); await use(/Open/); await calm(); log('clapper found');
    await walk(-9.8, 1.2); await use(/./); await zone('town'); await calm();
    await walk(-2.2, 0.3); await use(/./); await zone('interior_shop'); await calm(); await walk(-1.2, 0.9); await use(/Talk/); await shopBuy(); await calm(); log('side quest:', (await info()).s.questStage);
    await walk(0, 2.3); await use(/./); await zone('town'); await calm();
    await walk(1.5, 0.2); await use(/./); await zone('dungeon'); await calm(); log('belfry'); await snap('belfry');
    await walk(0, -0.6, 0.35); await use(/Ring|arch|summit/i); await calm();
    for (const [x, z] of [[3.2, 0.5], [-3.2, 0.5], [0, -0.3]]) { await walk(x, z, 0.3); await use(/Ring/); await calm(); }
    log('puzzle solved:', (await info()).s.puzzleSolved); await snap('solved');
    for (let n = 0; n < 12 && !(await info()).s.defeatedEnemies.includes('patrol_belfry'); n++) await walk(3.9 + ((n % 3) - 1) * 0.8, 1.9, 0.4);
    await walk(0, -1.6, 0.4); await use(/./); log('quiet moment'); await p.waitForTimeout(2500); await snap('quiet');
    await until('boss starts', (i) => i.battle, 200000); await battle(); await p.waitForTimeout(2500); await snap('closing');
    await until('end screen', (i) => i.end, 200000); await p.waitForTimeout(1500); await snap('end'); log('END SCREEN:', (await p.textContent('#end-modal')).replace(/\s+/g, ' ').slice(0, 300));
    await p.click('#btn-dawn-town'); await calm(); await p.waitForTimeout(1500); await snap('dawn'); log('dawn town, boss defeated:', (await info()).s.bossDefeated);
  } catch (e) { errs.push(e.message); log('FAIL', e.message); }
  clearInterval(beat);
  log('bot', JSON.stringify(await p.evaluate(() => window.__bot))); log(errs.length ? `FAILED with ${errs.length} problem(s)` : 'PASSED with no console errors');
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
