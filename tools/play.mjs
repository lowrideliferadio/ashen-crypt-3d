// headless playtest + screenshots. usage: node tools/play.mjs <url> <outprefix> <w> <h> [script]
import puppeteer from 'puppeteer-core';
const [,, url, out, w = '844', h = '390', scriptName = 'town'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errs = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { errs.push(m.type() + ': ' + m.text()); } });
p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await p.goto(url, { timeout: 120000 }); await p.waitForFunction('window.ready', { timeout: 300000 });
const wait = ms => new Promise(r => setTimeout(r, ms));
const shot = async n => { await p.screenshot({ path: `${out}-${n}.png` }); console.log('shot', n); };
const ev = s => p.evaluate(s);
const steps = (await import('./scripts.mjs')).default[scriptName];
await steps({ p, ev, wait, shot });
console.log('ERRORS', errs.length); for (const e of errs.slice(0, 30)) console.log(' ', e);
await b.close();
