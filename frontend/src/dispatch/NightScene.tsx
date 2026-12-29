import type { Night } from './client';

// A schematic of the three allocations, independent of external map tiles.
const stops = [[134,195],[340,142],[529,211]];
const road = 'M-8 253 Q30 195 134 195 C238 195 186 272 278 249 S225 142 340 142 S372 254 529 211 Q600 198 661 249';
const blocks = Array.from({length:33},(_,i)=>({x:i*21,h:17+(i*41%58),w:12+(i*23%13)}));

function Shelter({x,y,i,label,count,need,here,hasStock}:{
  x:number;y:number;i:number;label:string;count:number;need:number;here:boolean;hasStock:boolean;
}) {
  const wall=['#ffb56a','#a1ddd0','#ffd490'][i];
  return <g transform={'translate('+x+' '+y+')'}>
    <ellipse rx="72" ry="16" cy="-14" fill="#0b2430" opacity=".65"/>
    <g transform="translate(0 -21)">
      <ellipse rx="57" ry="14" fill="#ffb34c" opacity=".18"/>
      <path d="M-48 1v-28h44v28" fill="#c3764d"/>
      <path d="M-52-26l16-21h44l-12 21z" fill="#517888"/>
      <path d="M-42-38l6-9H8" fill="none" stroke="#afccd1" strokeWidth="3"/>
      <path d="M-15 1v-38L7-57l22 20V1z" fill={wall}/>
      <path d="M29-37v38h21v-38z" fill="#be8157"/>
      <path d="M7-57h20l28 21H29z" fill="#456474"/>
      <path d="M-20-32L7-57h21l25 20M7-57l26 24" fill="none" stroke="#e3ebe4" strokeLinejoin="round" strokeWidth="4"/>
      <path d="M-1 1v-23h16V1" fill="#264457"/>
      <path d="M3-16h8V1H3zm-44-4h7v12h-7zm12 0h7v12h-7zm64-4h9v13h-9z" fill="#fff1af"/>
      <circle cx="7" cy="-36" r="5" fill="#fff4bc"/>
      <path d="M7-41v10M2-36h10" stroke="#a06042" strokeWidth="1.4"/>
    </g>
    <circle r="9" stroke="#102e41" strokeWidth="4" fill={hasStock?'#76efca':'#ffd385'}/>
    {here && <circle r="14" fill="none" stroke="#ffeab0" strokeWidth="2"/>}
    <g transform="translate(0 -119)">
      <rect x="-77" y="-4" width="154" height="34" rx="17" fill={here?'#ffe09d':'#153449'} stroke={here?'#fff0c4':'#54768a'}/>
      <text x="0" y="18" textAnchor="middle" fill={here?'#102b38':'#fff'} fontSize="14" fontWeight="650">{label} · {count}/{need}</text>
    </g>
  </g>;
}

export default function NightScene({s,names,site}:{s:Night;names:string[];site:number}) {
  return <svg className="scene" viewBox="0 0 660 290" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="dusk"><stop stopColor="#558893" stopOpacity=".57"/><stop offset="1" stopColor="#154059" stopOpacity="0"/></radialGradient>
      <radialGradient id="moon"><stop stopColor="#ffe3af" stopOpacity=".5"/><stop offset=".4" stopColor="#e5e5d6" stopOpacity=".1"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
      <g id="pine"><path d="M0 0V-11" stroke="#113447" strokeWidth="4"/><path d="M0-54l-10 23h4l-9 13h6l-9 12h36L9-18h6L6-31h4z" fill="#0b2936"/><path d="M0-54l10 23H6l9 13H9l9 12H0z" fill="#1e4f57"/></g>
    </defs>
    <ellipse cx="395" cy="165" rx="415" ry="212" fill="url(#dusk)"/>
    <circle cx="571" cy="43" r="92" fill="url(#moon)"/>
    <circle cx="571" cy="43" r="22" fill="#ffe3a8"/>
    {Array.from({length:61},(_,i)=><circle key={i} cx={(i*97+18)%651} cy={i*73%116+8} r={i%5===0?1.7:.9} fill="#fff6da" opacity={.34+(i%4)*.13}/>)}
    <path d="M-8 167Q102 68 203 122T399 99Q488 56 660 146V293H-8Z" fill="#2a5569"/>
    <path d="M-8 185Q75 105 210 150T512 118Q590 104 666 158V295H-8Z" fill="#1b4255"/>
    <g fill="#17374a">{blocks.map(({x,w,h},i)=><g key={x} transform={'translate('+x+' '+(190-h)+')'}>
      <rect width={w} height={h}/>
      {Array.from({length:Math.floor(h/12)},(_,j)=><rect key={j} x={j%2===0?4:w-7} y={j*10+5} width="4" height="4" fill={i%3===0?'#ffd492':'#99bdca'} opacity={j%3===0?.75:.35}/>)}
    </g>)}</g>
    <path d="M-8 200Q72 157 146 176T285 141Q355 98 426 154T568 175L665 165V294H-8Z" fill="#1b4550"/>
    <path d="M-8 229C158 213 189 189 276 197S476 178 666 211V294H-8Z" fill="#123545"/>
    {[[53,182,.68],[68,185,.96],[203,192,.85],[233,205,.54],[276,151,.7],[410,155,.72],[418,160,.5],[454,201,.9],[598,192,1.3],[619,189,.97],[648,196,.84]].map(([x,y,z])=><use key={x} href="#pine" transform={'translate('+x+' '+y+')scale('+z+')'}/>)}
    <path d={road} strokeWidth="17" stroke="#335967" fill="none"/>
    <path d={road} strokeWidth="13" stroke="#102c3b" fill="none"/>
    <path d={road} strokeWidth="2.5" stroke="#ffbc6a" strokeDasharray="5 7" fill="none" strokeLinecap="round"/>
    {stops.map(([x,y],i)=><Shelter key={i} x={x} y={y} label={names[i]} i={i} count={s.planned[i]} need={s.need[i]} here={i===site} hasStock={s.actual[i]>0}/>)}
    <g transform="translate(244 238)">
      <path d="M25-2l50-10v24L25 5" fill="#ffdb84" opacity=".24"/>
      <path d="M-32 8v-34a4 4 0 0 1 4-4H4V8z" fill="#ffb25e"/>
      <path d="M3-20h12l13 15V8H3z" fill="#f47a48"/>
      <path d="M7-17h7l9 11H7" fill="#e1f6ef"/>
      <path d="M-32 8h62" stroke="#ffddb1" strokeWidth="4"/>
      <path d="M-22-10q8-6 16 0m-8-8v2" stroke="#123245" fill="none" strokeWidth="4" strokeLinecap="round"/>
      {[-20,16].map(x=><g key={x}><circle cx={x} cy="9" r="7.5" fill="#0f2030"/><circle cx={x} cy="9" r="3" fill="#c3d4cf"/></g>)}
    </g>
    <path d="M-8 278Q100 218 202 281T451 268Q501 242 666 277V304H-8Z" fill="#0b2635"/>
    {[[16,273,1.2],[37,266,.8],[366,290,1.1],[390,286,.87],[553,274,.63],[577,267,.94],[631,280,1.5]].map(([x,y,z])=><use key={x} href="#pine" transform={'translate('+x+' '+y+')scale('+z+')'}/>)}
  </svg>;
}
