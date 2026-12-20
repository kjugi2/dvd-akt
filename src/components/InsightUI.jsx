import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {doc,getDoc} from "firebase/firestore";
import {db} from "../lib/firebase";
import {orgRoute,rangeValid,rangeLabel,yearRange,KINDS} from "../pages/insightsUtils";
import {formatCalendarDate} from "../pages/calendarDates";
import {durationLabel} from "../pages/dogadajiUtils";
import "./InsightUI.css";

export function useOrgName(orgId){
  const [name,setName]=useState("");
  useEffect(()=>{
    let active=true;setName("");
    if(orgId)getDoc(doc(db,"orgs",orgId)).then(s=>{if(active)setName(s.data()?.name||"");}).catch(()=>{});
    return()=>{active=false;};
  },[orgId]);
  return name||"Vatrogasno društvo";
}
export const number=value=>Number(value||0).toLocaleString("hr-HR",{maximumFractionDigits:2});
export function InsightHeader({title,subtitle,children}){return <header className="fi-header"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{children&&<div className="fi-actions">{children}</div>}</header>}
export function ActionLink({org,path,params,primary,children}){return <Link className={primary?"fi-btn fi-primary":"fi-btn fi-quiet"} to={orgRoute(org,path,params)}>{children}</Link>}
export function Panel({title,subtitle,action,children,className=""}){return <section className={"fi-panel "+className}><div className="fi-panel-head"><div><h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>}
export function Notice({error,children}){return <div className={error?"fi-error":"fi-notice"} role={error?"alert":undefined}>{children}</div>}
export function Empty({children}){return <div className="fi-empty">{children}</div>}
export function Metric({label,value,detail,tone="neutral",to}){
  const content=<><span className="fi-metric-label"><i/>{label}</span><strong>{value}</strong>{detail&&<small>{detail}</small>}</>;
  return to?<Link className={"fi-metric fi-metric-"+tone} to={to}>{content}</Link>:<div className={"fi-metric fi-metric-"+tone}>{content}</div>;
}
export function Tone({code,children}){return <span className={"fi-tone fi-tone-"+code}>{children}</span>}
export function DeadlineBadge({row}){return <Tone code={row.code}>{row.label}</Tone>}
export function Table({columns,rows,empty="Nema zapisa za prikaz.",className=""}){
  return rows.length?<div className={"fi-table-wrap "+className}><table className="fi-table"><thead><tr>{columns.map(c=><th key={c.key} scope="col">{c.label}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={row.id??row.key??index}>{columns.map(c=><td key={c.key} data-label={c.label}>{c.render?c.render(row):row[c.key]??"—"}</td>)}</tr>)}</tbody></table></div>:<Empty>{empty}</Empty>;
}
export function PeriodControls({period,onChange,kind="",onKind,now=new Date(),children}){
  const year=now.getFullYear();
  return <div className="fi-filter-panel">
    <div className="fi-period-shortcuts">
      <button type="button" className="fi-quiet" onClick={()=>onChange(yearRange(year))}>Ova godina</button>
      <button type="button" className="fi-quiet" onClick={()=>onChange(yearRange(year-1))}>Prošla godina</button>
      <button type="button" className="fi-quiet" onClick={()=>onChange({from:"",to:""})}>Sva razdoblja</button>
    </div>
    <div className="fi-period-fields">
      <label><span>Od</span><input type="date" value={period.from} onChange={e=>onChange({...period,from:e.target.value})}/></label>
      <label><span>Do</span><input type="date" value={period.to} onChange={e=>onChange({...period,to:e.target.value})}/></label>
      {onKind&&<label><span>Vrsta aktivnosti</span><select value={kind} onChange={e=>onKind(e.target.value)}><option value="">Sve aktivnosti</option>{KINDS.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>}
      {children}
    </div>
    <span className="fi-period-label">{rangeValid(period)?rangeLabel(period):"Datum završetka mora biti poslije početka."}</span>
  </div>;
}
export function MonthChart({rows}){
  if(!rows.length)return <Empty>Nema datiranih aktivnosti za odabrano razdoblje.</Empty>;
  const max=Math.max(1,...rows.map(r=>r.total));
  const chartMax=Math.max(4,Math.ceil(max/4)*4);
  return <div className="fi-chart">
    <div className="fi-chart-legend"><span><i className="fi-chart-intervention"/>Intervencije</span><span><i className="fi-chart-training"/>Vježbe i osposobljavanja</span><span><i className="fi-chart-other"/>Ostale aktivnosti</span><span><i className="fi-chart-youth"/>Podmladak</span></div>
    <div className="fi-chart-scroll"><div className="fi-chart-plot" style={{minWidth:rows.length>15?rows.length*39:undefined}}>
      <div className="fi-axis">{[4,3,2,1,0].map(n=><span key={n}>{Math.round(chartMax*n/4)}</span>)}</div>
      <div className="fi-chart-main"><div className="fi-gridlines">{[4,3,2,1,0].map(n=><i key={n} style={{bottom:n*25+"%"}}/>)}</div><div className="fi-bars" style={{gridTemplateColumns:`repeat(${rows.length},minmax(24px,1fr))`}}>
        {rows.map(r=><div className="fi-bar-cell" key={r.key} title={`${r.label}: ${r.total} događaja (${r.intervention} intervencija, ${r.training} vježbi/osposobljavanja, ${r.other} ostalo, ${r.youth||0} podmladak)`}><div className="fi-bar-track"><div className="fi-bar-stack" style={{height:Math.max(0,r.total/chartMax*100)+"%"}}>{r.total>0&&<span className="fi-bar-total">{r.total}</span>}{r.youth>0&&<i className="fi-chart-youth" style={{flex:r.youth}}/>}{r.other>0&&<i className="fi-chart-other" style={{flex:r.other}}/>}{r.training>0&&<i className="fi-chart-training" style={{flex:r.training}}/>}{r.intervention>0&&<i className="fi-chart-intervention" style={{flex:r.intervention}}/>}</div></div><span className="fi-bar-label">{r.label}</span></div>)}
      </div></div>
    </div></div>
  </div>;
}
export function CategoryBars({rows}){
  const total=rows.reduce((s,r)=>s+r.events,0);
  return total?<div className="fi-category-bars">{rows.map(r=><div className="fi-category" key={r.name}><div><strong>{r.name}</strong><span>{r.events} · {Math.round(r.events/total*100)}%</span></div><div className="fi-progress"><i style={{width:r.events/total*100+"%"}}/></div></div>)}</div>:<Empty>Nema kategorija s evidentiranim aktivnostima.</Empty>;
}
export function PrintHeader({orgName,title,period,now=new Date()}){
  return <div className="fi-document-header"><div><strong>{orgName}</strong><h2>{title}</h2><p>{period}</p></div><small>Izrađeno: {formatCalendarDate(now)}</small></div>;
}
export const printReport=()=>window.print();
