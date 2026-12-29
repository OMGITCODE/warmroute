import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  executablePath:process.env.CHROME_PATH || '/usr/bin/google-chrome', headless:true,
  protocolTimeout:30000,
  args:['--no-sandbox','--disable-dev-shm-usage']
});
const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const base = 'http://127.0.0.1:8082/';
const errors = [];
async function open(url, width) {
  const context = await browser.createBrowserContext();
  const p = await context.newPage();
  p.setDefaultTimeout(18000);
  p.on('pageerror', err => {errors.push(err.message); console.log('Browser:',err.message);});
  p.on('response', r => {if (r.url().endsWith('/dispatch') && r.status()!==200) console.log('Dispatch HTTP',r.status());});
  await p.setViewport({width,height:890});
  await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await p.goto(url,{waitUntil:'domcontentloaded'});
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
  console.log('Desktop loaded');
  await check(a);

  await a.click('[data-do=compare]');
  assert.equal(await a.$$eval('.reference',rows=>rows.length),3);
  await a.click('[data-do=compare]');
  await a.click('[data-do=share]');
  await a.waitForSelector('img.qr');
  assert.equal(await a.$eval('.share input',el=>el.value),a.url());
  await a.click('[data-do=share]');
  const share = a.url();
  assert.match(share, /#shift=[a-f0-9]{32}/);
  const phone = await open(share,360);
  await phone.bringToFront();
  await phone.click('button[lang="hi"]');
  await phone.waitForSelector('html[lang="hi"]');
  console.log('Phone loaded');
  await phone.evaluate(()=>document.fonts.ready);
  assert.ok(await phone.evaluate(()=>Array.from(document.fonts).some(f=>f.family.includes('Devanagari') && f.status==='loaded')), 'Hindi font did not load');
  await check(phone);
  await phone.type('#count','251');
  assert.ok(await phone.$eval('[data-do=count]',el=>el.disabled));
  await phone.focus('#count');
  await phone.keyboard.down('Control');
  await phone.keyboard.press('a');
  await phone.keyboard.up('Control');
  await phone.keyboard.press('Backspace');
  await phone.type('#count','50');
  assert.equal(await phone.$eval('#count',el=>el.value),'50');
  await phone.waitForSelector('[data-do=count]:enabled');
  await phone.click('[data-do=count]');
  await phone.waitForFunction(()=>document.querySelector('.score b').textContent==='42');
  await phone.waitForFunction(()=>document.querySelector('#count').value==='');
  await phone.type('#count','40');
  await phone.waitForSelector('[data-do=count]:enabled');
  await phone.click('[data-do=count]');
  await phone.waitForFunction(()=>document.querySelector('.score b').textContent==='32');
  await a.bringToFront();
  await a.waitForFunction(()=>document.querySelector('.version').textContent.includes('v2'));
  console.log('Headcount changes synchronized');
  await a.click('[data-do=route]');
  await phone.bringToFront();
  await phone.waitForSelector('[data-do=route][aria-pressed=true]');
  await a.bringToFront();
  await a.click('[data-do=weather]');
  await phone.bringToFront();
  await phone.waitForFunction(()=>document.querySelector('.temp').textContent==='3°C');
  await phone.click('[data-do=donate]');
  await a.bringToFront();
  await a.waitForFunction(()=>document.querySelector('.score b').textContent==='89');
  console.log('Cold snap and donation synchronized');
  await a.click('[data-do=race]');
  await a.waitForFunction(()=>document.querySelector('.notice').textContent.includes('blocked'));
  await phone.bringToFront();
  await phone.waitForSelector('[data-do=pickup]:enabled', {timeout:10000}).catch(async()=>{
    await phone.click('button.claimed');
    await phone.waitForSelector('[data-do=pickup]:enabled');
  });
  await phone.click('[data-do=pickup]');
  await a.bringToFront();
  await a.waitForSelector('[data-do=deliver]:enabled');
  await a.click('[data-do=deliver]');
  await a.waitForFunction(()=>document.querySelector('.score div:last-child b').textContent==='5');
  console.log('Delivery confirmed');
  await a.reload({waitUntil:'domcontentloaded'});
  await a.waitForSelector('button.delivered');
  await a.waitForSelector('[data-do=guide]:enabled');
  await a.click('[data-do=guide]');
  await a.waitForSelector('[data-do=pickup]:enabled');
  await a.click('[data-do=pickup]');
  await a.waitForSelector('[data-do=amount]:enabled');
  await a.select('[data-do=amount]','3');
  await a.click('[data-do=deliver]');
  await a.waitForSelector('[data-do=receipt]');
  await a.waitForFunction(()=>document.querySelector('.score div:last-child b').textContent==='8');
  await a.waitForFunction(()=>document.querySelector('.score b').textContent==='91');
  assert.match(await a.$eval('.exception',el=>el.textContent),/^2 /);
  assert.match(await a.$eval('.delta',el=>el.textContent),/89 → 91/);
  assert.equal(await a.$$eval('button.incomplete',buttons=>buttons.length),1);
  await check(a);
  await phone.bringToFront();
  await phone.waitForFunction(()=>document.querySelector('.score div:last-child b').textContent==='8');
  await phone.reload({waitUntil:'domcontentloaded'});
  await phone.waitForFunction(()=>document.querySelectorAll('button.delivered').length===2);
  await check(phone);
  console.log('PASS: partial receipt, accurate gap, second device, headcounts, QR, comparison, reload.');
  await a.bringToFront();
  await a.setOfflineMode(true);
  await a.waitForSelector('.warning');
  assert.ok(await a.$eval('[data-do=weather]',el=>el.disabled));
  await a.setOfflineMode(false);
  await a.waitForSelector('[data-do=weather]:enabled');
  assert.equal(await a.$eval('.score b',el=>el.textContent),'91');
  console.log('PASS: disconnected writes paused and shift restored on reconnect.');
  await a.click('[data-do=map]');
  await a.waitForSelector('.liveMap .pin-shelter');
  assert.equal(await a.$$eval('.liveMap .pin-shelter',pins=>pins.length),3);
  assert.equal(a.url(),share);
  await Promise.all([a.waitForNavigation({waitUntil:'domcontentloaded'}),a.click('a[href*="lab=1#/"]')]);
  await a.waitForSelector('a[href*="shift="]');
  assert.equal(await a.$eval('a[href*="shift="]', el=>el.href),share);
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop EN and 360px Hindi, axe, cross-screen updates, one winner, delivery, reload, simulator link.');
} catch (e) {
  for(const page of await browser.pages()) {
    if (page.url().startsWith(base)) console.log('State at failure',JSON.stringify(await page.evaluate(()=>['#count','.score','.notice','.ticket','.summary','.warning','.version'].map(sel=>{const el=document.querySelector(sel);return el?.value??el?.innerText;}))));
  }
  throw e;
} finally { await browser.close(); }
