import { useCallback, useEffect, useRef, useState } from 'react';
import { request, type Night } from './client';

export function useShift() {
  const [night,setNight] = useState<Night>();
  const [connection,setConnection] = useState('connecting');
  const newest = useRef(-1);
  const accept = useCallback((s?:Night) => {
    if (s && s.version > newest.current) {
      newest.current = s.version;
      setNight(s);
    }
  }, []);
  const refresh = useRef(()=>{});
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    let current:AbortController|undefined;
    let fallbackUntil = 0;
    let hidden = false;
    function stop() {
      clearTimeout(timer);
      current?.abort();
      current = undefined;
    }
    async function read(immediate=false) {
      stop();
      if (hidden) return;
      const controller = new AbortController();
      current = controller;
      const version = newest.current;
      const op = version < 0 ? 'open' : immediate || Date.now() < fallbackUntil ? 'read' : 'watch';
      try {
        const res = await request({op},version,controller.signal);
        if (controller !== current) return;
        if (res.error==='room_expired') {setConnection('expired');return;}
        if (!res.ok || !res.state) throw Error('offline');
        accept(res.state);
        setConnection('online');
        timer = setTimeout(read,Date.now()<fallbackUntil ? 4000 : 40);
      } catch {
        if (controller !== current) return;
        if (op === 'watch') {
          // Short reads keep the demo usable on proxies that close long requests.
          fallbackUntil = Date.now()+60000;
          timer = setTimeout(read,100);
        } else {
          setConnection('offline');
          timer = setTimeout(read,4000);
        }
      }
    }
    function resume() {
      hidden = document.hidden;
      if (hidden) stop();
      else void read(true);
    }
    function offline() {stop();setConnection('offline');}
    refresh.current = () => {setConnection('connecting');void read(true);};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    window.addEventListener('offline',offline);
    void read();
    return () => {
      stop();
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',resume);
      window.removeEventListener('offline',offline);
    };
  },[accept]);
  return {night,connection,accept,refresh:()=>refresh.current()};
}
