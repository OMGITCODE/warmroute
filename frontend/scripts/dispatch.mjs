import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome', headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage']
});
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const base = 'http://127.0.0.1:8082/';
const errors = [];
async function open(url, width) {
  const p = await browser.newPage();
  p.on('pageerror', err => errors.push(err.message));
  await p.setViewport({width,height:890});
  await p.goto(url);
  await p.waitForSelector('[data-do=weather]:enabled');
  return p;
}
async function check(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= page.viewport().width, 'page overflow: '+width);
  await page.addScriptTag({path:axe});
  const violations=await page.evaluate(async()=>{
    const report = await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
    return report.violations.map(v=>[v.id,v.nodes.slice(0,3).map(n=>n.target)]);
  });
  assert.deepEqual(violations,[]);
}
try {
  const a = await open(base,1340);
  await check(a);
  const share = a.url();
  assert.match(share, /#shift=[a-f0-9]{32}/);
  const phone = await open(share,360);
  await phone.click('button[lang="hi"]');
  await phone.waitForSelector('html[lang="hi"]');
  await check(phone);
  await a.click('[data-do=weather]');
  await phone.waitForFunction(()=>document.querySelector('.temp').textContent==='3°C');
  await phone.click('[data-do=donate]');
  await a.waitForFunction(()=>document.querySelector('.score b').textContent==='89');
  await a.click('[data-do=race]');
  await a.waitForFunction(()=>document.querySelector('.notice').textContent.includes('blocked'));
  await phone.waitForSelector('[data-do=pickup]:enabled', {timeout:10000}).catch(async()=>{
    await phone.click('button.claimed');
    await phone.waitForSelector('[data-do=pickup]:enabled');
  });
  await phone.click('[data-do=pickup]');
  await a.waitForSelector('[data-do=deliver]:enabled');
  await a.click('[data-do=deliver]');
  await a.waitForFunction(()=>document.querySelector('.score div:last-child b').textContent==='5');
  await a.reload();
  await a.waitForSelector('button.delivered');
  await a.click('a[href*="lab=1#/"]');
  await a.waitForSelector('a[href*="shift="]');
  assert.equal(await a.$eval('a[href*="shift="]', el=>el.href),share);
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop EN and 360px Hindi, axe, cross-screen updates, one winner, delivery, reload, simulator link.');
} finally { await browser.close(); }
