export type Bundle = {
  id: string; source: string; point: number; site: number; owner?: string; until?: number; received?: number; receivedAt?: number; gapBefore?: number; gapAfter?: number;
  stage: 'open' | 'claimed' | 'moving' | 'delivered';
};
export type Change = {previous?: number; short?: number; version: number; action: string; at: number; owner?: string; site?: number; bundle?: string; value?: number | boolean};
export type Night = {
  version: number; temperature: number; shorter: boolean; originalKm: number; bestKm: number; sites: string[]; volunteers: string[];
  people: number[]; serverTime: number; other: number[]; planned: number[]; baseline: number[]; actual: number[]; need: number[]; size: number;
  short: number; floor: number; baselineFloor: number; bundles: Bundle[]; history: Change[];
};

export const token = () => crypto.randomUUID().replaceAll('-', '');
const hash = location.hash.startsWith('#shift=') ? location.hash.slice(7) : '';
export const room = /^[a-f0-9]{32}$/.test(hash) ? hash : token();
history.replaceState(null, '', '#shift=' + room);
try { sessionStorage.setItem('wr.shift', room); } catch { /* URL still works */ }

export type Command = {op: string; owner?: string; bundle?: string; value?: number | boolean; site?: number};
export async function request(command: Command, version?: number, signal?: AbortSignal) {
  // The same body (and key) is reused if the reply was lost.
  const body = JSON.stringify({...command, version, room, key:token()});
  const watching = command.op === 'watch';
  for (let attempt=0; ; attempt++) {
    try {
      const timeout = AbortSignal.timeout(watching ? 22000 : 12000);
      const res = await fetch('/dispatch', {method:'POST', headers:{'Content-Type':'application/json'},
        body, cache:'no-store', signal: signal && AbortSignal.any ? AbortSignal.any([signal,timeout]) : timeout});
      if (res.status >= 500) throw Error('service');
      const data = await res.json() as {state?:Night; error?:string};
      if (res.ok && !data.state) throw Error('service');
      return {ok:res.ok, state:data.state, error:data.error};
    } catch (err) {
      if (watching || signal?.aborted || attempt === 1) throw err;
      await new Promise(resolve => setTimeout(resolve,350));
    }
  }
}
