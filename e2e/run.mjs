// End-to-end check of the built app in Edge with a fake bike. Run `npm run build` first.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const shots = 'e2e/shots';
mkdirSync(shots, { recursive: true });
const load = (f) => JSON.parse(readFileSync(`tests/fixtures/${f}.json`, 'utf8'));

// A steady stretch of each capture, looped long enough for a real ride.
const ftmsRiding = load('bike-ftms').filter(([t]) => t > 20_000 && t < 40_000).map((p) => p[1]);
const FTMS = {
  name: 'BIKE-FTMS', service: 0x1826, characteristic: 0x2ad2, period: 500,
  packets: loopFtms(ftmsRiding, 5000),
};
const CSC = {
  name: 'BIKE-CSC', service: 0x1816, characteristic: 0x2a5b, period: 1000,
  packets: makeCsc(3000),
};

/** Repeats captured packets while keeping the odometer climbing, as the real bike does. */
function loopFtms(packets, count) {
  let metres = 0;
  return Array.from({ length: count }, (_, i) => {
    const b = Buffer.from(packets[i % packets.length], 'hex');
    if (b.length > 4) {
      metres += b.readUInt16LE(2) / 100 / 3.6 / 1; // one long packet per second
      b.writeUIntLE(Math.floor(metres / 10) * 10, 6, 3);
    }
    return b.toString('hex');
  });
}
/** The same bike with the power field left out, as some FTMS bikes do. */
const noWatts = (hex) => {
  const b = Buffer.from(hex, 'hex');
  if (b.length === 4) return hex;
  b.writeUInt16LE(b.readUInt16LE(0) & ~(1 << 6), 0);
  return b.toString('hex');
};
/** Same layout and 3:1 wheel ratio as the captured CSC packets, at a steady 80 rpm. */
function makeCsc(count) {
  return Array.from({ length: count }, (_, i) => {
    const turns = Math.floor((i * 80) / 60);
    const time = Math.round(((turns * 60) / 80) * 1024) % 65536;
    const b = Buffer.alloc(11);
    b.writeUInt8(3, 0);
    b.writeUInt32LE(turns * 3 + 18930, 1);
    b.writeUInt16LE(time, 5);
    b.writeUInt16LE(turns, 7);
    b.writeUInt16LE(time, 9);
    return b.toString('hex');
  });
}

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' });
const url = 'http://localhost:4179/';
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
const scenarios = {};

async function open(bike, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true,
    colorScheme: 'dark', serviceWorkers: 'block', ...options,
  });
  if (bike) {
    await context.addInitScript({ path: 'e2e/fake-bluetooth.js' });
    await context.addInitScript(`installFakeBike(${JSON.stringify(bike)})`);
  } else {
    await context.addInitScript("Object.defineProperty(navigator,'bluetooth',{value:undefined})");
  }
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !page.offline && errors.push(m.text()));
  await page.clock.install({ time: new Date('2026-12-22T18:00:00') });
  await page.goto(url);
  return { context, page };
}
const step = (s) => console.log('·', s);
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const dash = (page) =>
  page.locator('.dash strong').allTextContents().then(([time, miles, watts]) => ({ time, miles: +miles, watts: +watts }));
const shot = (page, name) => page.screenshot({ path: `${shots}/${name}.png` });
/** The demo is hidden unless the address has ?demo. */
async function demoRide(page) {
  await page.goto(url);
  await button(page, 'Settings').click();
  assert.equal(await page.getByText('Demo', { exact: true }).count(), 0, 'no demo for riders');
  await button(page, 'Close').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.goto(`${url}?demo`);
  await button(page, 'Settings').click();
  await button(page, 'Start a demo ride').click();
  await button(page, 'Pause').waitFor();
}
async function addRider(page, name, color) {
  await page.getByLabel('Name').fill(name);
  if (color) await page.locator(`.swatches input[value=${color}]`).check({ force: true });
  await button(page, 'Add rider').click();
}

// ---- FTMS bike, full journey
scenarios.ftms = async () => {
  const { context, page } = await open(FTMS, { reducedMotion: 'reduce' }); // ten minutes of animation frames is slow
  await shot(page, '01-first-run');
  await addRider(page, 'Alex');
  step('first rider created');
  await shot(page, '02-ride-empty');

  await button(page, 'Routes').click();
  for (const r of ["Ride Paul Revere's ride", 'Ride The Shire to Mordor', 'Ride Kanto gym circuit']) await button(page, r).click();
  await page.evaluate(() => scrollTo(0, 0));
  await shot(page, '03-routes');

  await button(page, 'New route').click();
  await button(page, 'Create and start riding it').click();
  await page.getByText('Give the route a name.').waitFor();
  await page.getByLabel('Name', { exact: true }).fill('Lap of the lake');
  await page.getByLabel(/Total distance/).fill('2');
  await button(page, 'Add a stop').click();
  await page.getByLabel('Stop name').fill('Boathouse');
  await page.getByLabel(/Distance from the start/).fill('5');
  await button(page, 'Create and start riding it').click();
  await page.getByText('between 0 and 2').waitFor();
  await page.getByLabel(/Distance from the start/).fill('1.2');
  await shot(page, '04-create-route');
  await button(page, 'Create and start riding it').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  step('custom route created, bad input refused');

  await button(page, 'Ride').click();
  await page.evaluate(() => (fakeBike.cancel = true));
  await button(page, 'Connect bike and ride').click();
  await button(page, 'Connect bike and ride').waitFor();
  assert.equal(await page.locator('.error').count(), 0, 'closing the chooser is not an error');
  await page.evaluate(() => (fakeBike.cancel = false));
  await button(page, 'Connect bike and ride').click();
  await button(page, 'Pause').waitFor();
  await page.clock.runFor(600_000);
  let d = await dash(page);
  assert.match(d.time, /^(9:5\d|10:0\d)$/, `ten minutes rode as ${d.time}`);
  assert.ok(d.miles > 2 && d.miles < 3.2, `distance ${d.miles}`);
  assert.ok(d.watts >= 15 && d.watts <= 35, `watts from the bike ${d.watts}`);
  await shot(page, '05-riding');
  step(`rode 10 min: ${JSON.stringify(d)}`);

  // Stop pedalling: the clock stops. Start again: it carries on.
  await page.evaluate(() => (fakeBike.silent = true));
  await page.clock.runFor(60_000);
  const stopped = await dash(page);
  await page.getByText('Stopped. Pedal to carry on.').waitFor();
  assert.equal(stopped.watts, 0);
  await page.evaluate(() => (fakeBike.silent = false));
  await page.clock.runFor(5000);
  step('auto-pause works');

  // Bluetooth drops, stays away for a while, comes back.
  await page.evaluate(() => { fakeBike.unreachable = true; fakeBike.drop(); });
  await page.getByText(/Lost the bike/).waitFor();
  await page.clock.runFor(20_000);
  await page.evaluate(() => (fakeBike.unreachable = false));
  await page.clock.runFor(20_000);
  await page.getByText('Bike connected').waitFor();
  step('reconnected by itself');

  // Pause.
  await button(page, 'Pause').click();
  const paused = await dash(page);
  await page.clock.runFor(30_000);
  assert.deepEqual((await dash(page)).miles, paused.miles);
  await button(page, 'Resume').click();
  await page.clock.runFor(5000);

  // The tab dies in mid-ride.
  const before = await dash(page);
  await page.reload();
  await page.getByText('Unfinished ride').waitFor();
  await shot(page, '06-unfinished');
  await button(page, 'Carry on with this ride').click();
  const after = await dash(page);
  assert.ok(Math.abs(after.miles - before.miles) < 0.05, 'miles survive a reload');
  await button(page, 'Connect').click();
  await page.clock.runFor(120_000);
  step('ride survived a reload');

  await button(page, 'Finish').click();
  await button(page, 'Tap again to finish').click();
  await page.getByText('Ride saved').waitFor();
  await page.getByText('You reached Finish').waitFor();
  assert.equal(await page.locator('.sheet').getByText('estimated').count(), 0, 'power came from the bike');
  await page.waitForTimeout(400);
  await shot(page, '07-summary');
  await button(page, 'Done').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  const card = page.locator('.route-card', { hasText: 'Lap of the lake' });
  await card.getByLabel('Completed 1 time').waitFor();
  step('route completed, started over, badge shows 1');

  await card.click();
  await page.waitForTimeout(300);
  await shot(page, '08-custom-route');
  await page.goBack();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  step('Back button closes a sheet');

  // Second rider is separate.
  await button(page, /Switch rider/).click();
  await button(page, 'Add a rider').click();
  await addRider(page, 'Sam', 'purple');
  await page.locator('.sheet').first().waitFor();
  await page.goBack();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await button(page, 'Rider: Sam. Switch rider').waitFor();
  await page.getByText('Where to?').waitFor();
  await button(page, 'Progress').click();
  await page.getByText('Your rides and totals show up here').waitFor();

  // Ride typed in by hand.
  await button(page, 'Add a ride').click();
  await page.getByLabel('Minutes').fill('45');
  await page.getByLabel('Miles').fill('12.5');
  await button(page, 'Add ride').click();
  await page.getByText('added by hand').waitFor();
  step('riders are independent, manual ride added');

  // Delete the ride: totals follow.
  await button(page, /Switch rider/).click();
  await page.waitForTimeout(200);
  await shot(page, '09-riders');
  await page.locator('.rider-sign', { hasText: 'Alex' }).click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await page.locator('.list .row').last().click();
  await button(page, 'Delete ride').click();
  await button(page, /Tap again to delete/).click();
  await page.getByText('Your rides and totals show up here').waitFor();
  await button(page, 'Ride').click();
  assert.equal(await page.getByLabel('Completed 1 time').count(), 0);
  step('deleting a ride moves the routes back');
  await context.close();
};

// ---- cadence-only bike
scenarios.csc = async () => {
  const { context, page } = await open(CSC, { colorScheme: 'light', reducedMotion: 'reduce' });
  await addRider(page, 'Alex', 'blue');
  await page.evaluate(() => (fakeBike.off = true));
  await button(page, 'Connect bike and ride').click();
  await page.getByText('Bluetooth is off or missing').waitFor();
  await page.evaluate(() => (navigator.brave = {}));
  await button(page, 'Connect bike and ride').click();
  await page.getByText('Brave has Bluetooth turned off').waitFor();
  await page.evaluate(() => (fakeBike.off = false));
  await button(page, 'Connect bike and ride').click();
  await button(page, 'Pause').waitFor();
  await page.clock.runFor(600_000);
  const low = await dash(page);
  // 80 rpm × 6.258 m × 10 min = 5.0 km = 3.11 mi
  assert.ok(Math.abs(low.miles - 3.11) < 0.05, `distance ${low.miles}`);
  await page.getByText('Watts, est.').waitFor();
  for (let i = 0; i < 6; i++) await button(page, 'Raise Resistance').click();
  await page.clock.runFor(3000);
  const high = await dash(page);
  assert.ok(high.watts > low.watts * 1.8, `load raises watts: ${low.watts} → ${high.watts}`);
  await shot(page, '10-csc-riding-light');
  const quiet = await open({ ...FTMS, packets: FTMS.packets.slice(0, 200).map(noWatts) }, { reducedMotion: 'reduce' });
  await addRider(quiet.page, 'Alex');
  await button(quiet.page, 'Connect bike and ride').click();
  await quiet.page.clock.runFor(20_000);
  await quiet.page.getByText('Watts, est.').waitFor();
  await quiet.page.getByText('Match your knob').waitFor();
  await quiet.context.close();
  step(`cadence-only bike: ${JSON.stringify(low)}, then ${high.watts} W at 60%`);
  await context.close();
};

// ---- imported history, tablet, no Bluetooth
scenarios.history = async () => {
  const now = new Date('2026-12-22T18:00:00').getTime();
  const DAY = 86_400_000;
  const active = ['shire-mordor', 'wot-last-battle', 'pokemon-kanto', 'pct', 'paul-revere'];
  const rides = Array.from({ length: 74 }, (_, i) => {
    const startedAt = now - i * 1.6 * DAY - 3_600_000;
    const min = 28 + ((i * 7) % 23);
    const distanceM = min * (470 + ((i * 37) % 110));
    const power = Array.from({ length: min * 12 }, (_, k) =>
      Math.round(95 + 30 * Math.sin(k / 31) + 14 * Math.sin(k / 5 + i) + ((k * 7919) % 13)));
    return {
      id: `r${i}`, profileId: 'old-phone-alex', startedAt, endedAt: startedAt + min * 60_000,
      movingMs: min * 60_000, distanceM, averageW: power.reduce((a, b) => a + b) / power.length,
      peakW: Math.max(...power), averageRpm: 78, source: 'ftms', powerEstimated: false,
      credits: Object.fromEntries(active.map((id) => [id, distanceM])), power,
    };
  });
  const file = `${shots}/backup.json`;
  writeFileSync(file, JSON.stringify({
    format: 'mile-marker-backup', version: 1, exportedAt: now, rides, routes: [],
    profiles: [
      { id: 'old-phone-alex', name: 'alex', color: 'green', createdAt: 1, updatedAt: 1, activeRoutes: active, resets: {}, loadPct: 30 },
      { id: 'sam', name: 'Sam', color: 'purple', createdAt: 2, updatedAt: 2, activeRoutes: [], resets: {}, loadPct: 30 },
    ],
  }));
  const { context, page } = await open(null, { viewport: { width: 1180, height: 820 } });
  await addRider(page, 'Alex');
  await page.getByText('This browser cannot reach your bike').waitFor();
  await button(page, 'Settings').click();
  for (let round = 0; round < 2; round++) {
    await page.setInputFiles('input[type=file]', file);
    await page.locator('.sheet').getByText(round ? '0 new rides' : '74 new rides').waitFor();
  }
  await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await page.locator('.sheet').getByText('not a There and Back backup').waitFor();
  await shot(page, '11-settings-tablet');
  await button(page, 'Close').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  step('backup imported, matched rider by name, importing twice adds nothing');

  await demoRide(page);
  await page.clock.runFor(45_000);
  await shot(page, '12-demo-tablet');
  await button(page, 'Grid').click();
  await shot(page, '12b-demo-tablet-grid');
  await button(page, 'Cards').click();
  await button(page, 'Finish').click();
  await button(page, 'Tap again to finish').click();
  await page.getByText('Demo rides are not saved').waitFor();
  await page.waitForTimeout(300);
  await shot(page, '13-demo-summary');
  await button(page, 'Done').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });

  await button(page, 'Progress').click();
  await page.waitForTimeout(300);
  await shot(page, '14-progress-tablet');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, '15-progress-phone');
  await page.locator('.list .row').nth(5).click();
  await page.waitForTimeout(300);
  await shot(page, '16-ride-detail');
  await button(page, 'Close').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await button(page, 'Ride').click();
  await page.locator('.route-card').first().click();
  await page.waitForTimeout(300);
  await shot(page, '17-mordor');
  await button(page, 'Close').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await button(page, 'Routes').click();
  await page.screenshot({ path: `${shots}/18-routes-full.png`, fullPage: true });

  // Landscape phone while riding.
  await page.setViewportSize({ width: 844, height: 390 });
  await button(page, 'Ride').click();
  await demoRide(page);
  await page.clock.runFor(20_000);
  await page.waitForTimeout(500);
  await page.evaluate(() => scrollTo(0, 0));
  await shot(page, '19-landscape');

  const bar = await button(page, 'Finish').boundingBox();
  const tabs = await page.locator('.tabs').boundingBox();
  assert.ok(bar.y + bar.height <= tabs.y, 'Finish is not hidden behind the tabs');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(wide, false, 'no sideways scrolling');
  await context.close();
};

// ---- reordering and the grid
scenarios.arrange = async () => {
  const { context, page } = await open(FTMS);
  await addRider(page, 'Alex', 'orange');
  await button(page, 'Routes').click();
  for (const r of ['The Shire to Mordor', 'Kanto gym circuit', 'Pacific Crest Trail', 'Route 66']) {
    await button(page, `Ride ${r}`).click();
  }
  await button(page, 'Ride').click();
  const order = () => page.locator('.active li').evaluateAll((l) => l.map((x) => x.dataset.id));
  const scenery = () => page.locator('.ride-card .scene').evaluate((e) => e.style.background);
  const middle = async (loc) => {
    const b = await loc.boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const item = (id) => page.locator(`.active li[data-id="${id}"]`);
  const mordor = await scenery();

  // Mouse, by the grip, first past third.
  await item('shire-mordor').scrollIntoViewIfNeeded();
  const [gx, gy] = await middle(item('shire-mordor').locator('.grip'));
  const [, ty] = await middle(item('pct'));
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx, gy + 30, { steps: 3 });
  await page.mouse.move(gx, ty + 4, { steps: 8 });
  await shot(page, '20-dragging');
  await page.mouse.up();
  assert.deepEqual(await order(), ['pokemon-kanto', 'pct', 'shire-mordor', 'route-66']);
  assert.equal(await page.locator('.sheet').count(), 0, 'a drag does not open the route');
  assert.notEqual(await scenery(), mordor, 'the first route sets the scenery');

  // Escape puts it back.
  const [ex, ey] = await middle(item('pokemon-kanto').locator('.grip'));
  await page.mouse.move(ex, ey);
  await page.mouse.down();
  await page.mouse.move(ex, ey + 200, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(await order(), ['pokemon-kanto', 'pct', 'shire-mordor', 'route-66']);

  // Keyboard, twice in a row, so focus has to follow the card.
  await item('route-66').locator('.grip').focus();
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(50);
  await page.keyboard.press('ArrowUp');
  await page.clock.runFor(50);
  assert.deepEqual(await order(), ['pokemon-kanto', 'route-66', 'pct', 'shire-mordor']);

  // Finger in the grid: a quick swipe scrolls, a hold drags.
  await button(page, 'Grid').click();
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await item('pokemon-kanto').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  let [sx, sy] = await middle(item('pokemon-kanto'));
  await touch('touchStart', sx, sy);
  await touch('touchMove', sx, sy - 40);
  await touch('touchMove', sx, sy - 90);
  await touch('touchEnd');
  assert.deepEqual(await order(), ['pokemon-kanto', 'route-66', 'pct', 'shire-mordor'], 'a swipe does not reorder');
  await page.waitForTimeout(400);
  [sx, sy] = await middle(item('pokemon-kanto'));
  const [dx, dy] = await middle(item('pct'));
  await touch('touchStart', sx, sy);
  await page.clock.runFor(400);
  for (let i = 1; i <= 8; i++) await touch('touchMove', sx + ((dx - sx) * i) / 8, sy + ((dy - sy) * i) / 8);
  await shot(page, '21-dragging-grid');
  await touch('touchEnd');
  assert.deepEqual(await order(), ['route-66', 'pct', 'pokemon-kanto', 'shire-mordor']);
  await page.clock.runFor(200);

  // Order and view are both remembered, and a tap still opens a route.
  await page.reload();
  await page.locator('.active .tile').first().waitFor();
  assert.deepEqual(await order(), ['route-66', 'pct', 'pokemon-kanto', 'shire-mordor']);
  await item('pct').locator('.tile').tap();
  await page.locator('.sheet').getByText('Pacific Crest Trail').waitFor();
  await button(page, 'Close').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
  await button(page, 'Routes').click();
  await page.waitForTimeout(200);
  await shot(page, '22-routes-grid');
  await button(page, 'Cards').click();
  assert.equal(await page.locator('.tiles').count(), 0);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(wide, false, 'no sideways scrolling');
  step('reordered by mouse, touch and keyboard; grid and order remembered');
  await context.close();
};

// ---- where a new route starts
scenarios.start = async () => {
  const { context, page } = await open(null);
  await addRider(page, 'Alex', 'blue');
  await button(page, 'Routes').click();
  await button(page, 'Ride Kanto gym circuit').click(); // no rides yet, so nothing to ask
  assert.equal(await page.locator('.sheet').count(), 0);
  await button(page, 'Progress').click();
  await button(page, 'Add a ride').click();
  await page.getByLabel('Minutes').fill('60');
  await page.getByLabel('Miles').fill('20');
  assert.match(await page.getByLabel('Started').inputValue(), /T1[67]:/, 'the start follows the minutes');
  const suggested = await page.getByLabel('Started').inputValue();
  await page.getByLabel('Started').fill('2026-12-22T17:50');
  await button(page, 'Add ride').click();
  await page.getByText('would end in the future').waitFor();
  await page.getByLabel('Started').fill(suggested);
  await button(page, 'Add ride').click();
  const gone = () => page.locator('.sheet').waitFor({ state: 'detached' });
  await gone();

  await button(page, 'Routes').click();
  const card = (name) => page.locator('.cards > li', { hasText: name });
  const at = async (name) => (await card(name).locator('.route-line b').first().textContent()).trim();

  // Closing the question adds nothing.
  await button(page, "Ride Paul Revere's ride").click();
  await page.getByText('Where do you want to start?').waitFor();
  await page.waitForTimeout(300);
  await shot(page, '23-start');
  await button(page, 'Close').click();
  await gone();
  assert.equal(await card("Paul Revere's ride").count(), 0);

  await button(page, "Ride Paul Revere's ride").click();
  await button(page, /Include my previous rides/).click();
  await gone();
  assert.equal(await at("Paul Revere's ride"), '7.0'); // 20 miles on a 13-mile route
  await card("Paul Revere's ride").getByLabel('Completed 1 time').waitFor();

  await button(page, 'Ride The Shire to Mordor').click();
  await button(page, /^From 0/).click();
  await gone();
  assert.equal(await at('The Shire to Mordor'), '0.0');

  // Changing your mind later, in both directions.
  await card('The Shire to Mordor').locator('.route-card').click();
  await button(page, 'Include my previous rides').click();
  await button(page, /Tap again to move to 20.0 mi/).click();
  assert.equal(await button(page, 'Include my previous rides').count(), 0);
  await page.goBack();
  await gone();
  assert.equal(await at('The Shire to Mordor'), '20.0');
  await card('The Shire to Mordor').locator('.route-card').click();
  await button(page, 'Restart from zero').click();
  await button(page, /Tap again to clear/).click();
  await page.goBack();
  await gone();
  assert.equal(await at('The Shire to Mordor'), '0.0');

  // Removed and added again: it can carry on.
  await button(page, 'Ride Kanto gym circuit').click();
  assert.equal(await card('Kanto').count(), 0);
  await button(page, 'Ride Kanto gym circuit').click();
  assert.equal(await button(page, /Include my previous rides/).count(), 0, 'same as where it was, so not offered');
  await button(page, /Where I left off/).click();
  await gone();
  assert.equal(await at('Kanto gym circuit'), '20.0');

  // A new custom route asks as well.
  await button(page, 'New route').click();
  await page.getByLabel('Name', { exact: true }).fill('Commute');
  await page.getByLabel(/Total distance/).fill('50');
  await button(page, 'Create and start riding it').click();
  await button(page, /Include my previous rides/).click();
  await gone();
  assert.equal(await at('Commute'), '20.0');

  // Later rides add on top, and it all survives a reload.
  await button(page, 'Progress').click();
  await page.locator('.list .row').last().click();
  await page.locator('.sheet').getByText(/Kanto gym circuit.*Paul Revere.*Commute/).waitFor();
  await button(page, 'Close').click();
  await gone();
  await page.clock.runFor(3_600_000);
  await button(page, 'Add a ride').click();
  await page.getByLabel('Minutes').fill('10');
  await page.getByLabel('Miles', { exact: true }).fill('3');
  await button(page, 'Add ride').click();
  await gone();
  await page.reload();
  await button(page, 'Routes').click();
  assert.equal(await at('Commute'), '23.0');
  assert.equal(await at("Paul Revere's ride"), '10.0');
  assert.equal(await at('The Shire to Mordor'), '3.0');
  step('routes start from 0, from previous rides, or where they were');

  // Adding a route halfway through a ride.
  await button(page, 'Ride').click();
  await demoRide(page);
  await page.clock.runFor(30_000);
  await button(page, 'Routes').click();
  await button(page, 'Ride Pacific Crest Trail').click();
  await button(page, /Include my previous rides/).click();
  await gone();
  const withRide = Number(await at('Pacific Crest Trail'));
  assert.ok(withRide > 25, `the ride under way counts too: ${withRide}`);
  await button(page, 'Ride Route 66').click();
  await button(page, /^From 0/).click();
  await gone();
  assert.ok(Number(await at('Route 66')) < 1);
  step('works in the middle of a ride');
  await context.close();
};

// ---- offline after the first visit
scenarios.offline = async () => {
  const { context, page } = await open(FTMS, { serviceWorkers: 'allow' });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => {
    if (navigator.serviceWorker.controller) r();
    else navigator.serviceWorker.addEventListener('controllerchange', r);
  })));
  await context.setOffline(true);
  page.offline = true; // failed requests are the point here
  await page.reload();
  await page.getByText('There and Back').waitFor();
  assert.ok(await page.evaluate(() => document.fonts.load('16px Barlow').then((f) => f.length > 0)));
  step('works offline');
  await context.close();
};

// Scenarios use separate browser contexts, so they run at the same time.
// Pick some by name: node e2e/run.mjs csc offline
const only = process.argv.slice(2);
const names = Object.keys(scenarios).filter((n) => only.length === 0 || only.includes(n));
const results = await Promise.allSettled(names.map((n) => scenarios[n]()));
await browser.close();
await server.close();
results.forEach((r, i) => {
  console.log(`${r.status === 'fulfilled' ? 'PASS' : 'FAIL'} ${names[i]}`);
  if (r.status === 'rejected') console.error(r.reason);
});
if (errors.length > 0) console.error('Console errors:', errors);
const ok = errors.length === 0 && results.every((r) => r.status === 'fulfilled');
process.exit(ok ? 0 : 1);
