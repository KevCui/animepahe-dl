#!/usr/bin/env node
// Setup (Node >= 22.15):
//   npm install camoufox playwright-core
//   npx camoufox fetch

const url = 'https://animepahe.pw';
const configPath = __dirname + '/config.json';
const fs = require('fs').promises;

const log = (...args) => console.log('[getcf]', ...args);

const watchdog = setTimeout(() => {
  console.error('[getcf] gave up after 180s');
  process.exit(1);
}, 180_000);

const importCamoufox = async () => {
  const emitWarning = process.emitWarning;
  process.emitWarning = (warning, ...args) => {
    const code = warning?.code ?? (typeof args[0] === 'object' ? args[0]?.code : args[1]);
    if (code === 'CAMOUFOX_RENAMED') return;
    emitWarning.call(process, warning, ...args);
  };
  try {
    return await import('camoufox');
  } finally {
    process.emitWarning = emitWarning;
  }
};

async function main() {
  const { Camoufox } = await importCamoufox();
  log('launching camoufox');

  const browser = await Camoufox({
    headless: true,
    humanize: true,
    os: 'linux',
    locale: 'en-US',
    viewport: null,
  });
  log('browser up');

  try {
    const page = await browser.newPage();

    page
      .goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
      .catch((err) => log(`goto: ${err.message.split('\n')[0]}`));
    log(`navigating to ${url}`);

    await page
      .waitForSelector('button.navbar-toggler', { state: 'attached', timeout: 90_000 })
      .then(() => log('page ready'))
      .catch(() => log('button.navbar-toggler not found; continuing'));

    let cf = null;
    for (let i = 0; i < 20 && !cf; i++) {
      cf = (await page.context().cookies()).find((c) => c.name === 'cf_clearance');
      if (!cf) {
        if ((i + 1) % 5 === 0) log(`waiting for cf_clearance (${i + 1}s)`);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    if (!cf) throw new Error('No cf_clearance cookie found');

    const ua = await page.evaluate(() => navigator.userAgent);
    await fs.writeFile(configPath, JSON.stringify({ cf: cf.value, ua }, null, 2), 'utf-8');
    log(`wrote ${configPath}`);
  } finally {
    await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 10_000))]).catch(() => {});
  }
}

main()
  .then(() => {
    clearTimeout(watchdog);
    process.exit(0);
  })
  .catch((err) => {
    clearTimeout(watchdog);
    console.error(err);
    process.exit(1);
  });
