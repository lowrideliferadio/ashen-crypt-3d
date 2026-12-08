import puppeteer from 'puppeteer-core';
const [,, url, out, w='900', h='900'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h });
p.on('console', m => console.log('CONSOLE', m.type(), m.text())); p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.goto(url); await p.waitForFunction('window.ready', { timeout: 120000 }); await new Promise(r => setTimeout(r, 300));
await p.screenshot({ path: out }); await b.close();
