import { useMemo } from 'react';
import { ReliefMap } from '../components/ReliefMap';
import { seed } from '../../../shared/engine/seed';
import type { State } from '../../../shared/contract';
import type { Night } from './client';

// Only borrow geography and sample identities. Serverpod owns every assignment.
function project(s:Night): State {
  const at = new Date().toISOString();
  const city = seed({minTempC:s.temperature,source:'demo',fetchedAt:at},at);
  const status = {open:'available',claimed:'claimed',moving:'in_transit',delivered:'delivered'} as const;
  const shelters = city.shelters.map((site,i)=>({...site,receivedExternal:{blanket:s.other[i],jacket:0}}));
  const bundles = s.bundles.map(b=>({
    id:b.id, version:s.version, item:'blanket' as const, quantity:b.stage==='delivered'?(b.received??s.size):s.size, status:status[b.stage],
    shelterId:shelters[b.site]?.id, pointId:city.points[b.point].id,
    volunteerId:city.volunteers.find(v=>v.name===b.owner)?.id,
  }));
  return {...city,shelters,bundles,allocations:[],statuses:shelters.map((site,i)=>({
    shelterId:site.id,item:'blanket',covered:s.planned[i],delivered:s.actual[i]-s.other[i],need:s.need[i]
  }))};
}

export default function ShiftMap({night, site, choose}:{night:Night;site:number;choose:(i:number)=>void}) {
  const state=useMemo(()=>project(night),[night]);
  return <ReliefMap state={state} highlightShelterId={state.shelters[site].id}
    onSelectShelter={id=>choose(state.shelters.findIndex(s=>s.id===id))}/>;
}
