import { useShift } from './useShift';
import NightScene from './NightScene';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Qr } from '../components/Qr';
import { request, token, type Change, type Command } from './client';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-devanagari';
import '@fontsource/archivo-black/400.css';
import './dispatch.css';

const ShiftMap = lazy(()=>import('./ShiftMap'));

function Dispatch() {
  const [map,setMap] = useState(false);
  const {night,accept,connection,refresh}=useShift();
  const desk=useRef<HTMLElement>(null);
  const plan=useRef<HTMLElement>(null);
  const [compare,setCompare]=useState(false);
  const [amount,setAmount]=useState('20');
  const [headcount,setHeadcount]=useState('');
  const [arrival,setArrival]=useState('5');
  const [raceMs,setRaceMs]=useState(0);
  const [copied,setCopied]=useState(false);
  const [hi,setHi] = useState(()=>{try {return localStorage.getItem('warmroute.lang')==='hi';} catch {return false;}});
  const [site,setSite] = useState(0);
  const [owner,setOwner] = useState('Riya');
  const [busy,setBusy] = useState(false);
  const [share,setShare] = useState(false);
  const [message,setMessage] = useState('');
  const [reportSite,setReportSite] = useState<number>();
  const [selected,setSelected] = useState('');
  const trn = (en:string, hindi:string) => hi ? hindi : en;
  const names = hi ? ['स्टेशन रोड','कोकर','लालपुर'] : ['Station Road','Kokar','Lalpur'];
  const describe = (e:Change) => {
    const who = (e.owner ?? '')+' · '+(e.bundle ?? '');
    const dest = names[e.site ?? 0];
    switch(e.action) {
      case 'headcount': return dest+' · '+e.previous+' → '+e.value+trn(' people',' लोग');
      case 'donate': return trn(dest+' received '+e.value+' blankets',dest+' को '+e.value+' कंबल मिले');
      case 'route': return e.value ? trn('Shorter trips enabled','छोटी यात्राएँ चालू') : trn('Original trips restored','मूल यात्राएँ बहाल');
      case 'weather': return trn('Forecast changed','तापमान बदला')+' · '+e.value+'°C';
      case 'claim': return who+trn(' reserved for ',' आरक्षित • ')+dest;
      case 'pickup': return who+trn(' on the way to ',' रवाना • ')+dest;
      case 'deliver': return who+' · '+dest+trn(' received ',' को मिले ')+(e.value ?? 5)+'/5';
      case 'expired': return who+trn(' reservation expired',' आरक्षण समाप्त');
      default: return who+trn(' released',' वापस किया');
    }
  };

  useEffect(() => {
    try {localStorage.setItem('warmroute.lang',hi ? 'hi':'en');} catch { /* Language still works for this page. */ }
    document.documentElement.lang = hi ? 'hi' : 'en';
    document.title = trn('WarmRoute · Ranchi dispatch','WarmRoute · रांची वितरण');
  }, [hi]);
  const s = night;
  const online = connection === 'online';
  const locked = busy || !online;
  function restart() {
    history.replaceState(null,'','/#shift=' + token());
    location.reload();
  }
  async function act(cmd:Command, race=false) {
    if (!s || locked) return;
    setBusy(true);
    setReportSite(cmd.site);
    setMessage('');
    setRaceMs(0);
    const started = performance.now();
    try {
      const version = s.version;
      const calls = race ? ['Riya','Aman'].map(name=>request({...cmd,owner:name},version)) : [request(cmd,version)];
      const replies = await Promise.all(calls);
      for (const res of replies) accept(res.state);
      if (race) {
        const wins = replies.filter(r=>r.ok);
        const lost = replies.filter(r=>r.error==='already_claimed');
        const winner = wins[0]?.state?.bundles.find(b=>b.id===cmd.bundle)?.owner;
        if (wins.length===1 && lost.length===1 && winner) {
          setRaceMs(Math.round(performance.now()-started));
          setOwner(winner);
          setArrival('5');
          setSelected(cmd.bundle!);
          setMessage(trn(winner+' reserved '+cmd.bundle+'. The second request was blocked. One pickup only.',
            winner+' ने '+cmd.bundle+' लिया। दूसरा अनुरोध रोका गया।'));
        } else setMessage(trn('Another change arrived. Review the current plan.', 'योजना बदली है। फिर से देखें।'));
      } else {
        const res = replies[0];
        const e = res.state?.history[0];
        if (res.ok && e) {
          setMessage(describe(e));
          if(cmd.op==='headcount') setHeadcount('');
          if(cmd.op==='pickup' || cmd.op==='release') setArrival('5');
        }
        else if (res.error==='donation_limit') setMessage(trn('Demo limit reached. Start a new night.', 'नई रात शुरू करें।'));
        else setMessage(trn('This plan changed. Check the latest assignment and try again.', 'योजना बदल गई। नया आवंटन देखें।'));
      }
    } catch {
      refresh();
      setMessage(trn('Reply lost. Check the log before trying again.', 'जवाब नहीं मिला। पहले गतिविधि देखें।'));
    } finally {setBusy(false);}
  }
  const open = s?.bundles.find(b=>b.stage==='open' && b.site>=0);
  const active = s?.bundles.find(b=>b.id===selected) ?? s?.bundles.find(b=>['claimed','moving'].includes(b.stage)) ?? open ?? s?.bundles[0];
  const next = active?.stage === 'open' ? 'claim' : active?.stage === 'claimed' ? 'pickup' : 'deliver';
  const sum=(nums:number[])=>nums.reduce((a,b)=>a+b,0);
  const delivered = s ? sum(s.actual)-sum(s.other) : 0;
  const missing = s ? s.bundles.filter(b=>b.stage==='delivered').length*s.size-delivered : 0;
  const target = active?.stage==='open' && active.site>=0 ? active : open;
  const go = (el:HTMLElement|null)=>{
    el?.focus({preventScroll:true});
    el?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  };
  const choose=(i:number)=>{setSite(i);setHeadcount('');};
  const race=()=>{if(target) void act({op:'claim',bundle:target.id},true);};
  const siteName = active && active.site>=0 ? names[active.site] : trn('In reserve','अतिरिक्त');
  const clock=(time:number)=>new Date(time).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const noDonation=!Number.isInteger(+amount)||+amount<1||+amount>50;
  const noCount=!Number.isInteger(+headcount)||+headcount<1||+headcount>250||+headcount===s?.people[site];
  const cold = s?.temperature===3;
  const onHold = active && active.stage !== 'open' && active.stage !== 'delivered';
  return <div className="wr">
    <header>
      <div className="brand"><img src="/icon.svg" width="36" height="36" alt=""/>WarmRoute</div>
      <span className="sync"><i className={online?'dot':'dot wait'}/>{online ? trn('Live on Serverpod','Serverpod पर लाइव') : trn('Connecting','जुड़ रहा है')}</span>
      <div className="controls">
        <button onClick={()=>setHi(!hi)} lang={hi?'en':'hi'}>{hi?'English':'हिन्दी'}</button>
        <button onClick={restart}>{trn('New night','नई रात')}</button>
        <button className="ink" data-do="share" aria-expanded={share} onClick={()=>setShare(!share)}>{trn('Invite a phone','फ़ोन जोड़ें')} ↗</button>
      </div>
    </header>
    {share && <aside className="share">
      <Qr value={location.href} size={128}/>
      <div><b>{trn('Run the same shift on two devices','दो फ़ोन पर एक ही योजना देखें')}</b>
        <p>{trn('Anyone with this link can edit this fictional shift for 24 hours.','लिंक वाला कोई भी व्यक्ति 24 घंटे तक यह अभ्यास बदल सकता है।')}</p>
        <input aria-label={trn('Shift link','लिंक')} readOnly value={location.href} onFocus={e=>e.target.select()}/>
        <button onClick={async()=>{try {await navigator.clipboard.writeText(location.href);setCopied(true);} catch {document.querySelector<HTMLInputElement>('.share input')?.select();}}}>{copied?trn('Copied','कॉपी किया'):trn('Copy link','लिंक कॉपी करें')}</button>
      </div>
    </aside>}
    <main>
      {!s && connection==='connecting' && <div className="lead welcome" role="status">
        <div className="story">
          <div className="kicker">{trn('Ranchi  /  Winter relief demo','रांची  /  शीत राहत अभ्यास')}</div>
          <h1>{trn('One city.','एक शहर।')}<br/><em>{trn('Three shelters.','तीन आश्रय।')}</em></h1>
          <p>{trn('Opening the shared plan on Serverpod…','Serverpod से योजना आ रही है…')}</p>
        </div>
      </div>}
      {!online && (s || connection!=='connecting') && <div role="status" className="warning">{connection==='connecting' ? trn('Opening your shift…','योजना खुल रही है…') : connection==='expired' ? trn('This shift expired. Start a new night.','समय समाप्त। नई रात शुरू करें।') : trn('Connection lost. Updates paused while we reconnect.','कनेक्शन टूटा। फिर से जुड़ रहे हैं।')}{connection==='offline' && <button onClick={refresh}>{trn('Try again','फिर प्रयास करें')}</button>}</div>}
      {s && active && <>
        <div className="lead">
          <div className="story">
            <div className="kicker">{trn('Ranchi  /  Winter relief demo','रांची  /  शीत राहत अभ्यास')} <span className="temp">{s.temperature}°C</span></div>
            <h1>{s.bundles.length*s.size} {trn('blankets.','कंबल।')}<br/><em>{sum(s.people)} {trn('people.','लोग।')}</em></h1>
            <p>{trn('Three shelters share one supply. Race two volunteers for the same pickup, then count what arrives.','तीन आश्रय और सीमित कंबल। एक बंडल के लिए दो स्वयंसेवक भेजें और गिनें कि कितने कंबल पहुँचे।')}</p>
            <div className="controls">
              <button className="accent" data-do="guide" disabled={locked} onClick={()=>{
                if (!onHold && target && active.stage!=='delivered') race();
                go(desk.current);
              }}>{onHold?trn('Continue handoff','वितरण जारी रखें'):active.stage==='delivered'||!target?trn('View handoff','वितरण देखें'):trn('Race two volunteers','दो स्वयंसेवकों की रेस')} <span aria-hidden>→</span></button>
              <button className="outline" onClick={()=>{setCompare(true);go(plan.current);}}>{trn('Compare plans','तुलना करें')}</button>
            </div>
          </div>
          <div className="art">
            <NightScene s={s} site={active.site} names={names}/>
            <div className="key">{trn('Planned / needed  ·  Illustrative view','योजना / ज़रूरत  ·  सांकेतिक चित्र')}</div>
          </div>
        </div>
        <div className="score">
          <div><b>{s.short}</b><span>{trn('short after dispatch','योजना के बाद कमी')}</span></div>
          <div><b>{s.baselineFloor}% → {s.floor}%</b><span>{trn('lowest shelter coverage','न्यूनतम कवरेज')}</span></div>
          <div><b>{sum(s.other)}</b><span>{trn('from other donors','अन्य दान')}</span></div>
          <div><b>{delivered}</b><span>{trn('delivered by us','हमने पहुँचाए')}</span></div>
        </div>
        <div className="grid">
          <section className="plan" tabIndex={-1} ref={plan} aria-labelledby="plan-title">
            <div className="heading">
              <h2 id="plan-title">{trn('Shelter coverage','आश्रयों की ज़रूरत')}</h2>
              <button className="quiet" data-do="compare" aria-pressed={compare} onClick={()=>setCompare(!compare)}>{compare?trn('Hide comparison','तुलना हटाएँ'):trn('Compare plans','तुलना करें')}</button>
            </div>
            <div className="legend"><span>{trn('Planned','योजना')}</span><span>{trn('Received','मिले')}</span>{compare&&<span>{trn('First come, first served','पहले आओ, पहले पाओ')}</span>}</div>
            <div className="bars">
              {names.map((name,i)=><div key={i} className="row">
                <div className="heading"><strong>{name}</strong><span><b>{s.planned[i]}</b> / {s.need[i]} {trn('planned','योजना')}</span></div>
                <div className="track" aria-hidden>
                  <i style={{width:Math.min(100,100*s.planned[i]/s.need[i])+'%'}}/>
                  <i className="actual" style={{width:Math.min(100,100*s.actual[i]/s.need[i])+'%'}}/>
                </div>
                {compare && <div className="track reference" aria-hidden><i style={{width:Math.min(100,100*s.baseline[i]/s.need[i])+'%'}}/></div>}
                <small>{s.actual[i]} {trn('received','मिले')} · {Math.max(0,s.need[i]-s.planned[i])} {trn('still needed','और चाहिए')}{compare && <b> · {trn('In order','क्रम से')} {s.baseline[i]}</b>}</small>
              </div>)}
            </div>
            {compare && <p className="explain">{trn(
              'Filling shelters in order would cover just '+s.baselineFloor+'% at the least served shelter. Giving each bundle to the lowest covered share brings that to '+s.floor+'%.',
              'क्रम से बाँटने पर सबसे कम कवरेज '+s.baselineFloor+'% है। हर बंडल सबसे कम कवरेज वाले आश्रय को देने पर यह '+s.floor+'% है।')}</p>}
            <details><summary>{trn('How the split works','वितरण कैसे तय होता है')}</summary>
              <p>{trn('Both plans include outside donations, confirmed arrivals and trips already reserved. Each new five-blanket bundle goes to the shelter with the lowest percentage covered. Ties favour Lalpur, then Kokar. The comparison fills Station Road, Kokar and Lalpur in that order.','दोनों योजनाओं में बाहरी दान, मिली मदद और आरक्षित यात्राएँ शामिल हैं। हर पाँच कंबल सबसे कम कवरेज वाले आश्रय को मिलते हैं। बराबरी पर लालपुर, फिर कोकर को प्राथमिकता है। तुलना में क्रम स्टेशन रोड, कोकर और लालपुर है।')}</p>
            </details>
            <div className="scenario">
              <div className="heading"><h3>{trn('Change the forecast','तापमान बदलें')}</h3>
                <button className="ice" disabled={locked} data-do="weather" onClick={()=>act({op:'weather',value:cold?8:3})}>{cold?trn('Return to 8°C','8°C पर लौटें'):trn('Cold snap · 3°C','ठंड बढ़ाएँ · 3°C')}</button></div>
              <p>{trn('Below 5°C this demo plans for two blankets per person.','5°C से नीचे इस अभ्यास में हर व्यक्ति के लिए दो कंबल चाहिए।')}</p>
            </div>
          </section>
          <section className="claim" ref={desk} tabIndex={-1} aria-labelledby="desk-title">
            <div className="heading"><h2 id="desk-title">{trn('Delivery desk','वितरण केंद्र')}</h2><small className="version">{trn('Shift','पाली')} · v{s.version}</small></div>
            <div className="steps">
              {[trn('Reserve','आरक्षण'),trn('Pick up','पिकअप'),trn('Count in','गिनती')].map((label,i)=>
                <span className={i<['open','claimed','moving','delivered'].indexOf(active.stage)?'done':''} key={i}>{i+1} · {label}</span>)}
            </div>
            <div className="ticket">
              <strong>{active.id} · {active.source} → {siteName}</strong>
              <p>{active.stage==='delivered'?trn('Handoff recorded','वितरण दर्ज हुआ'):active.stage==='moving'?trn('In transit. How many reached the shelter?','रास्ते में। आश्रय में कितने पहुँचे?'):active.stage==='claimed'?trn('Reserved for up to 15 minutes','15 मिनट के लिए आरक्षित'):active.site<0?trn('No more bundles needed here.','अभी और बंडल नहीं चाहिए।'):trn('5 blankets · Available for pickup','5 कंबल · उपलब्ध')}</p>
              {active.stage==='delivered'?<div className="receipt" data-do="receipt">
                <b>{active.received??s.size}/{s.size} {trn('received','मिले')}</b>
                <span>{active.owner}{active.receivedAt?' · '+clock(active.receivedAt)+' IST':''}</span>
                {active.gapBefore!=null && active.gapAfter!=null && <strong className="delta">{trn('Citywide shortage at handoff','वितरण के समय कुल कमी')} · {active.gapBefore} → {active.gapAfter}</strong>}
                {(active.received??s.size)<s.size && <span>{s.size-(active.received??s.size)} {trn('unaccounted for. The plan has been recalculated.','का हिसाब बाकी है। योजना फिर से बनी है।')}</span>}
              </div>:<div className="controls">
                {onHold ? <strong className="driver">{active.owner}</strong> : <select aria-label={trn('Demo volunteer','स्वयंसेवक')} value={owner} disabled={busy} onChange={e=>setOwner(e.target.value)}>{s.volunteers.map(n=><option key={n}>{n}</option>)}</select>}
                {active.stage==='moving' && <select aria-label={trn('Blankets received','मिले कंबल')} data-do="amount" value={arrival} disabled={locked} onChange={e=>{setSelected(active.id);setArrival(e.target.value);}}>
                  {[5,4,3,2,1,0].map(q=><option key={q} value={q}>{q} / 5</option>)}
                </select>}
                <button className="ink" disabled={locked||active.site<0} data-do={next} onClick={()=>{
                  setSelected(active.id);
                  void act({op:next,bundle:active.id,owner:active.owner??owner,...(next==='deliver'?{value:+arrival}:{})});
                }}>{next==='claim'?trn('Reserve','आरक्षित करें'):next==='pickup'?trn('Pick up','उठाएँ'):trn('Confirm receipt','रसीद दर्ज करें')}</button>
                {active.stage==='claimed' && <button disabled={locked} onClick={()=>act({op:'release',bundle:active.id,owner:active.owner})}>{trn('Release','छोड़ें')}</button>}
              </div>}
              {active.stage==='moving' && <small className="try">{trn('Try 3 / 5 to see what happens when two blankets go missing.','दो कंबल कम पहुँचने का असर देखने के लिए 3 / 5 चुनें।')}</small>}
            </div>
            <div role="status" className={'notice'+(raceMs?' won':'')}>{busy?trn('Checking with Serverpod…','जाँच जारी है…'):message || (active.stage==='open'&&target?trn('Two volunteers, one bundle. Try the race below.','दो स्वयंसेवक, एक बंडल। नीचे रेस आज़माएँ।'):trn('Select a bundle to see its status.','जानकारी के लिए बंडल चुनें।'))}
              {raceMs>0 && <small>{trn('Two replies in ','दो जवाब मिले ')}{raceMs} ms</small>}
            </div>
            <div className="bundles">{s.bundles.map(b=><button key={b.id} className={b.stage+(b.stage==='delivered'&&(b.received??s.size)<s.size?' incomplete':'')} aria-pressed={active.id===b.id} disabled={busy} onClick={()=>{
              setSelected(b.id);setArrival('5');setMessage('');setRaceMs(0);
            }}>{b.id}<small>{b.stage==='delivered'?(b.received??s.size)+'/'+s.size+((b.received??s.size)<s.size?' !':' ✓'):b.owner ?? names[b.site] ?? trn('Spare','शेष')}</small></button>)}</div>
            <button data-do="race" className="race" disabled={locked||!target} onClick={race}>{target?trn('Race Riya and Aman for ','रिया और अमन की रेस • ')+target.id:trn('No open pickups','कोई खुला पिकअप नहीं')} ↗</button>
          </section>
        </div>
        <section className="reports">
          <div className="heading">
            <h2>{trn('Report from a shelter','आश्रय से सूचना')}</h2>
            <select aria-label={trn('Reporting shelter','आश्रय चुनें')} data-do="site" value={site} onChange={e=>choose(+e.target.value)}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select>
          </div>
          <p>{trn('Update the number of people or record blankets already received from another donor. Reserved trips stay fixed.','लोगों की संख्या बदलें या दूसरे दाता से मिले कंबल दर्ज करें। आरक्षित यात्राएँ नहीं बदलेंगी।')}</p>
          <div className="reportGrid">
            <div><label htmlFor="count">{trn('People at ','लोग · ')}{names[site]} <small>({trn('now ','अभी ')}{s.people[site]})</small></label>
              <div className="controls"><input id="count" type="number" inputMode="numeric" min="1" max="250" placeholder="1–250" value={headcount} onChange={e=>setHeadcount(e.target.value)}/>
              <button className="ink" data-do="count" disabled={locked||noCount} onClick={()=>act({op:'headcount',site,value:+headcount})}>{trn('Update count','संख्या बदलें')}</button></div>
            </div>
            <div><label htmlFor="amount">{trn('Outside donation','बाहरी दान')} <small>({trn('1–50 blankets','1–50 कंबल')})</small></label>
              <div className="controls"><input id="amount" type="number" inputMode="numeric" min="1" max="50" value={amount} onChange={e=>setAmount(e.target.value)}/>
              <button className="ink" disabled={locked||noDonation} data-do="donate" onClick={()=>act({op:'donate',site,value:+amount})}>{trn('Add donation','दान जोड़ें')}</button></div>
            </div>
          </div>
          {reportSite===site && message && <p>{message}</p>}
          <p className="summary" role="status">{names[site]} · {s.actual[site]} {trn('received','मिले')} · {s.planned[site]} {trn('planned','योजना')} · {Math.max(0,s.need[site]-s.planned[site])} {trn('still needed','और चाहिए')} · {trn('Total gap','कुल कमी')} {s.short}</p>
        </section>
        <section className="trips" aria-labelledby="trip-heading">
          <div className="heading">
            <div>
              <h2 id="trip-heading">{trn('Same coverage, shorter trips','उतनी ही मदद, कम दूरी')}</h2>
              <p>{trn('Compare open bundles only. Reserved pickups stay fixed. Distances are straight lines, not road directions.','केवल खुले बंडलों की तुलना। आरक्षित पिकअप नहीं बदलेंगे। दूरी सीधी रेखा में है।')}</p>
            </div>
            <button className="ink" data-do="route" aria-pressed={s.shorter} disabled={locked} onClick={()=>act({op:'route',value:!s.shorter})}>
              {s.shorter?trn('Restore original trips','मूल योजना'):trn('Use shorter trips','दूरी कम करें')}
            </button>
          </div>
          <button data-do="map" onClick={()=>setMap(!map)} aria-expanded={map}>
            {map ? trn('Hide map','नक्शा बंद करें') : trn('Map this shift','वितरण का नक्शा')}
          </button>
          {map && <div className="liveMap">
            <p>{trn('Squares show stock waiting for pickup. Tap a shelter to select it for a donation.','चौकोर निशान बचे हुए कंबल दिखाते हैं। दान के लिए आश्रय चुनें।')} · {names[site]}</p>
            <Suspense fallback={<p>{trn('Loading map…','नक्शा खुल रहा है…')}</p>}><ShiftMap night={s} site={site} choose={choose}/></Suspense>
          </div>}
          <div className="tripdata">
            <div><strong>{s.originalKm.toFixed(1)} → {s.bestKm.toFixed(1)} km</strong>
              <small>{trn('Original and shortest total for open bundles','खुले बंडलों की मूल और न्यूनतम कुल दूरी')}</small></div>
            <div><strong>{Math.max(0,s.originalKm-s.bestKm).toFixed(1)} km</strong>
              <small>{s.shorter?trn('Estimated reduction in this plan','अनुमानित कमी'):trn('Potential reduction','संभावित कमी')}</small></div>
          </div>
          <div className="routes">
            {['BIT Mesra','Firayalal','Doranda'].map(origin=><div key={origin}><b>{origin}</b>
              {names.map((name,i)=>{
                const ids=s.bundles.filter(b=>b.source===origin && b.stage==='open' && b.site===i).map(b=>b.id);
                return ids.length ? <div key={i}>→ {name} <small>{ids.join(' · ')}</small></div> : null;
              })}
              {!s.bundles.some(b=>b.source===origin && b.stage==='open' && b.site>=0) && <small>{trn('No open pickups','कोई पिकअप शेष नहीं')}</small>}
            </div>)}
          </div>
        </section>
        <section className="log">
          {missing>0 && <div className="exception">{missing} {trn('blankets unaccounted for across closed trips. Only counted arrivals are credited.','कंबलों का हिसाब बाकी है। केवल मिले कंबल गिने गए हैं।')}</div>}<h2>{trn('Shift log','गतिविधि')}</h2>{!s.history.length && <p>{trn('Your first change will appear here.','पहला बदलाव यहाँ दिखेगा।')}</p>}
          {s.history.slice(0,6).map(e=><div key={e.version}><time>{clock(e.at)} IST</time> {describe(e)}{e.short!=null && <small>{trn('Gap','कमी')} · {e.short}</small>}</div>)}
        </section>
      </>}
      {(s || connection==='offline') && <footer><div><strong>{trn('Explore the full simulator','पूरा सिम्युलेटर खोलें')}</strong>
        <p>{trn('Separate browser data for the 3D map, offline mode and advanced planning.','3D नक्शा, ऑफ़लाइन मोड और उन्नत योजना के लिए अलग ब्राउज़र डेटा।')}</p></div>
        <a href="/?lab=1#/coordinator">{trn('Open city map','नक्शा खोलें')} ↗</a>
        <a href="/?lab=1#/">{trn('All features','सभी सुविधाएँ')} ↗</a>
      </footer>}
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Dispatch/>);
