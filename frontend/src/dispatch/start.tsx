import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Qr } from '../components/Qr';
import { request, token, type Change, type Command, type Night } from './client';
import '@fontsource-variable/inter';
import '@fontsource/archivo-black/400.css';
import './dispatch.css';

const ShiftMap = lazy(()=>import('./ShiftMap'));

function Dispatch() {
  const [map,setMap] = useState(false);
  const [night, setNight] = useState<Night>();
  const newest = useRef(-1);
  const [hi,setHi] = useState(()=>{try {return localStorage.getItem('warmroute.lang')==='hi';} catch {return false;}});
  const [site,setSite] = useState(0);
  const [owner,setOwner] = useState('Riya');
  const [busy,setBusy] = useState(false);
  const [share,setShare] = useState(false);
  const [message,setMessage] = useState('');
  const [connection,setConnection] = useState('connecting');
  const [selected,setSelected] = useState('');
  const trn = (en:string, hindi:string) => hi ? hindi : en;
  const names = hi ? ['स्टेशन रोड','कोकर','लालपुर'] : ['Station Road','Kokar','Lalpur'];
  const describe = (e:Change) => {
    const who = (e.owner ?? '')+' · '+(e.bundle ?? '');
    const dest = names[e.site ?? 0];
    switch(e.action) {
      case 'donate': return trn(dest+' received '+e.value+' blankets',dest+' को '+e.value+' कंबल मिले');
      case 'route': return e.value ? trn('Shorter trips enabled','छोटी यात्राएँ चालू') : trn('Original trips restored','मूल यात्राएँ बहाल');
      case 'weather': return trn('Forecast changed','तापमान बदला')+' · '+e.value+'°C';
      case 'claim': return who+trn(' reserved for ',' आरक्षित • ')+dest;
      case 'pickup': return who+trn(' on the way to ',' रवाना • ')+dest;
      case 'deliver': return who+trn(' delivered to ',' पहुँचाया • ')+dest;
      case 'expired': return who+trn(' reservation expired',' आरक्षण समाप्त');
      default: return who+trn(' released',' वापस किया');
    }
  };

  function accept(s?:Night) {
    if (s && s.version > newest.current) {
      newest.current = s.version;
      setNight(s);
    }
  }
  useEffect(() => {
    try {localStorage.setItem('warmroute.lang',hi ? 'hi':'en');} catch { /* Language still works for this page. */ }
    document.documentElement.lang = hi ? 'hi' : 'en';
    document.title = trn('WarmRoute · Ranchi dispatch','WarmRoute · रांची वितरण');
  }, [hi]);
  useEffect(() => {
    let mounted = true;
    let timeout: ReturnType<typeof setTimeout>;
    let reading = false;
    async function load() {
      if (!mounted || reading) return;
      reading = true;
      try {
        if (!document.hidden || newest.current < 0) {
          const res = await request({op:newest.current < 0 ? 'open' : 'read'});
          if (!mounted) return;
          if (res.error === 'room_expired') {setConnection('expired'); return;}
          if (!res.ok) throw Error('offline');
          accept(res.state);
          setConnection('online');
        }
      } catch {if (mounted) setConnection('offline');}
      reading = false;
      if (mounted) timeout = setTimeout(load,4000);
    }
    function resume() {
      if (!document.hidden) { clearTimeout(timeout); void load(); }
    }
    document.addEventListener('visibilitychange',resume);
    void load();
    return () => { mounted = false; clearTimeout(timeout); document.removeEventListener('visibilitychange',resume); };
  }, []);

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
    setMessage('');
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
          setOwner(winner);
          setSelected(cmd.bundle!);
          setMessage(trn(winner+' reserved '+cmd.bundle+'. The second request was blocked. One pickup only.',
            winner+' ने '+cmd.bundle+' लिया। दूसरा अनुरोध रोका गया।'));
        } else setMessage(trn('Another change arrived. Review the current plan.', 'योजना बदली है। फिर से देखें।'));
      } else {
        const res = replies[0];
        const e = res.state?.history[0];
        if (res.ok && e) setMessage(describe(e));
        else if (res.error==='donation_limit') setMessage(trn('Demo limit reached. Start a new night.', 'नई रात शुरू करें।'));
        else setMessage(trn('This plan changed. Check the latest assignment and try again.', 'योजना बदल गई। नया आवंटन देखें।'));
      }
    } catch {
      setConnection('offline');
      setMessage(trn('Reply lost. Check the log before trying again.', 'जवाब नहीं मिला। पहले गतिविधि देखें।'));
    } finally {setBusy(false);}
  }
  const open = s?.bundles.find(b=>b.stage==='open' && b.site>=0);
  const active = s?.bundles.find(b=>b.id===selected) ?? s?.bundles.find(b=>['claimed','moving'].includes(b.stage)) ?? open ?? s?.bundles[0];
  const next = active?.stage === 'open' ? 'claim' : active?.stage === 'claimed' ? 'pickup' : 'deliver';
  const delivered = s ? s.bundles.filter(b=>b.stage==='delivered').length*s.size : 0;
  const cold = s?.temperature===3;
  const onHold = active && active.stage !== 'open' && active.stage !== 'delivered';
  return <div className="wr">
    <header>
      <div className="brand"><img src="/icon.svg" width="37" height="37" alt=""/>WarmRoute</div>
      <div className="controls">
        <button onClick={()=>setHi(!hi)} lang={hi?'en':'hi'}>{hi?'English':'हिन्दी'}</button>
        <button onClick={restart}>{trn('New night','नई रात')}</button>
        <button className="ink" aria-expanded={share} onClick={()=>setShare(!share)}>{trn('Invite a phone','फ़ोन जोड़ें')} ↗</button>
      </div>
    </header>
    {share && <aside className="share">
      <Qr value={location.href} size={128}/>
      <div><b>{trn('Run the same shift on two devices','दो फ़ोन पर एक ही योजना देखें')}</b>
        <p>{trn('Anyone with this link can edit this fictional shift for 24 hours.','लिंक वाला कोई भी व्यक्ति 24 घंटे तक यह अभ्यास बदल सकता है।')}</p>
        <input aria-label={trn('Shift link','लिंक')} readOnly value={location.href} onFocus={e=>e.target.select()}/>
      </div>
    </aside>}
    <main>
      <div className="kicker"><span className={online?'dot':'dot wait'}/>{trn('Ranchi • Winter relief demo','रांची • शीत राहत अभ्यास')} / {online?'Serverpod · PostgreSQL':connection}</div>
      {!online && <div role="status" className="warning">{connection==='connecting' ? trn('Opening your shift…','योजना खुल रही है…') : connection==='expired' ? trn('This shift expired. Start a new night.','समय समाप्त। नई रात शुरू करें।') : trn('Connection lost. Updates paused while we reconnect.','कनेक्शन टूटा। फिर से जुड़ रहे हैं।')}</div>}
      {s && active && <>
        <div className="lead">
          <h1>{trn('Where should 45 blankets go?', '45 कंबल कहाँ भेजें?')}</h1>
          <p>{trn('77 people across three shelters. Try a cold snap, add a donation and race two volunteers for one bundle.', 'तीन आश्रयों में 77 लोग। ठंड बढ़ाएँ, दान जोड़ें और दो स्वयंसेवकों को एक बंडल लेने दें।')}</p>
        </div>
        <div className="grid">
          <section className="plan">
            <div className="heading"><h2>{trn('Tonight’s plan','आज की योजना')}</h2><b className="temp">{s.temperature}°C</b></div>
            <p>{trn('Below 5°C the demo doubles the target to two blankets per person.', '5°C से नीचे लक्ष्य प्रति व्यक्ति दो कंबल हो जाता है।')}</p>
            <div className="bars">
              {names.map((name,i)=><div key={name} className="row">
                <div className="heading"><strong>{name}</strong><span>{s.planned[i]} / {s.need[i]} {trn('planned','नियोजित')}</span></div>
                <div className="track" aria-hidden>
                  <i style={{width:Math.min(100,100*s.planned[i]/s.need[i])+'%'}}/>
                  <i className="actual" style={{width:Math.min(100,100*s.actual[i]/s.need[i])+'%'}}/>
                </div>
                <small>{s.actual[i]} {trn('received','मिले')} · {Math.max(0,s.need[i]-s.planned[i])} {trn('still needed after dispatch','वितरण के बाद भी कम')}</small>
              </div>)}
            </div>
            <div className="score"><div><b>{s.short}</b><span>{trn('still needed','और चाहिए')}</span></div><div><b>{s.baselineFloor}% → {s.floor}%</b><span>{trn('least-covered shelter','सबसे कम कवरेज')}</span></div><div><b>{delivered}</b><span>{trn('delivered by us','हमने पहुँचाए')}</span></div></div>
            <details><summary>{trn('Why this split?','यह आवंटन क्यों?')}</summary>
              <p>{trn('Compare filling Station Road first, then Kokar, then Lalpur, with giving the next five blankets to the shelter with the lowest percentage covered. Ties go to the outdoor camp, then Kokar. Reserved and moving bundles stay put. The percentages compare the lowest coverage in each plan.','एक तरीका क्रम से आश्रयों को भरना है। दूसरा हर पाँच कंबल सबसे कम कवरेज वाले आश्रय को देता है। बराबरी पर खुले शिविर, फिर कोकर को प्राथमिकता मिलती है। आरक्षित बंडल नहीं बदलते। प्रतिशत दोनों योजनाओं की न्यूनतम कवरेज दिखाते हैं।')}</p>
            </details>
            <div className="controls">
              <button className="ice" disabled={locked} data-do="weather" onClick={()=>act({op:'weather',value:cold?8:3})}>{cold?trn('Return to 8°C','8°C पर लौटें'):trn('Cold snap · 3°C','ठंड बढ़ाएँ · 3°C')}</button>
              <select aria-label={trn('Donation destination','दान का स्थान')} value={site} onChange={e=>setSite(+e.target.value)}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select>
              <button disabled={locked} data-do="donate" onClick={()=>act({op:'donate',site,value:20})}>{trn('+ 20 donated','+ 20 दान')}</button>
            </div>
          </section>
          <section className="claim">
            <div className="heading"><h2>{trn('One bundle, one pickup','एक बंडल, एक पिकअप')}</h2><small>v{s.version}</small></div>
            <p>{trn('Each bundle contains five blankets. Pick a bundle to see its next stop.','हर बंडल में पाँच कंबल हैं। अगला पड़ाव देखने के लिए बंडल चुनें।')}</p>
            <div className="bundles">{s.bundles.map(b=><button key={b.id} className={b.stage} aria-pressed={active.id===b.id} disabled={busy} onClick={()=>setSelected(b.id)}>{b.id}<small>{b.stage==='delivered'?'✓':b.owner ?? names[b.site] ?? trn('Reserve','शेष')}</small></button>)}</div>
            <div className="ticket"><strong>{active.id} · {active.source} → {names[active.site]??trn('Reserve','शेष')}</strong>
            <p>{active.stage==='delivered'?trn('Delivered','पहुँचाया गया'):active.stage==='moving'?trn('In transit','रास्ते में'):active.stage==='claimed'?trn('Reserved for up to 15 minutes','15 मिनट के लिए आरक्षित'):trn('Available','उपलब्ध')}</p>
            {active.stage!=='delivered' && <div className="controls">
              <select aria-label={trn('Demo volunteer','स्वयंसेवक')} value={onHold?active.owner:owner} disabled={!!onHold || busy} onChange={e=>setOwner(e.target.value)}>{s.volunteers.map(n=><option key={n}>{n}</option>)}</select>
              <button className="ink" disabled={locked||active.site<0} data-do={next} onClick={()=>{setSelected(active.id);void act({op:next,bundle:active.id,owner:active.owner??owner});}}>{next==='claim'?trn('Reserve','आरक्षित करें'):next==='pickup'?trn('Pick up','उठाएँ'):trn('Deliver','पहुँचाएँ')}</button>
              {active.stage==='claimed' && <button disabled={locked} onClick={()=>act({op:'release',bundle:active.id,owner:active.owner})}>{trn('Release','छोड़ें')}</button>}
            </div>}</div>
            <button data-do="race" className="accent" disabled={locked||!open} onClick={()=>act({op:'claim',bundle:active.stage==='open'&&active.site>=0?active.id:open?.id},true)}>{trn('Race Riya and Aman for ','रिया और अमन • ')}{active.stage==='open'&&active.site>=0?active.id:open?.id??'—'} ↗</button>
            <div role="status" className="notice">{busy?trn('Checking with Serverpod…','जाँच जारी है…'):message || trn('Two requests go to the same database at once.','एक साथ दो अनुरोध भेजे जाते हैं।')}</div>
          </section>
        </div>
        <section className="trips" aria-labelledby="trip-heading">
          <div className="heading">
            <div>
              <h2 id="trip-heading">{trn('Same coverage, shorter trips','उतनी ही मदद, कम दूरी')}</h2>
              <p>{trn('Compare open bundles only. Reserved pickups stay fixed. Distances are straight lines, not road directions.','केवल खुले बंडलों की तुलना। आरक्षित पिकअप नहीं बदलेंगे। दूरी सीधी रेखा में है।')}</p>
            </div>
            <button className="ink" data-do="route" aria-pressed={s.shorter} disabled={locked} onClick={()=>act({op:'route',value:!s.shorter})}>
              {s.shorter?trn('Restore original split','मूल योजना'):trn('Use shorter trips','दूरी कम करें')}
            </button>
          </div>
          <button data-do="map" onClick={()=>setMap(!map)} aria-expanded={map}>
            {map ? trn('Hide map','नक्शा बंद करें') : trn('Map this shift','वितरण का नक्शा')}
          </button>
          {map && <div className="liveMap">
            <p>{trn('Squares show stock waiting for pickup. Tap a shelter to select it for a donation.','चौकोर निशान बचे हुए कंबल दिखाते हैं। दान के लिए आश्रय चुनें।')} · {names[site]}</p>
            <Suspense fallback={<p>{trn('Loading map…','नक्शा खुल रहा है…')}</p>}><ShiftMap night={s} site={site} choose={setSite}/></Suspense>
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
        <section className="log"><h2>{trn('Shift log','गतिविधि')}</h2>{!s.history.length && <p>{trn('Your first change will appear here.','पहला बदलाव यहाँ दिखेगा।')}</p>}
          {s.history.slice(0,5).map(e=><div key={e.version}><time>{new Date(e.at).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'})} IST</time> {describe(e)}</div>)}
        </section>
      </>}
      <footer><div><strong>{trn('Explore the full simulator','पूरा सिम्युलेटर खोलें')}</strong>
        <p>{trn('Separate browser data for the 3D map, offline mode and advanced planning.','3D नक्शा, ऑफ़लाइन मोड और उन्नत योजना के लिए अलग ब्राउज़र डेटा।')}</p></div>
        <a href="/?lab=1#/coordinator">{trn('Open city map','नक्शा खोलें')} ↗</a>
        <a href="/?lab=1#/">{trn('All features','सभी सुविधाएँ')} ↗</a>
      </footer>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<Dispatch/>);
