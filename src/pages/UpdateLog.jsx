import {useState} from "react";
import FireTrackIcon from "../components/FireTrackIcon";
import {UPDATE_LOG,filterUpdates,localUpdateDate} from "./updateLogData.js";
import "./SuperAdmin.css";
import "./UpdateLog.css";

export default function UpdateLog(){
  const [query,setQuery]=useState("");
  const entries=filterUpdates(query);
  return <main className="sa-page ft-update-log">
    <header className="sa-heading"><div><h2>Dnevnik ažuriranja</h2><p>Pregled novih funkcija, poboljšanja i ispravaka FireTracka prema datumu izmjene koda.</p></div></header>
    <section className="sa-panel sa-create">
      <div className="ft-update-summary"><div className="sa-stat-icon"><FireTrackIcon name="clock" size={22}/></div><div><span className="sa-help">Posljednja evidentirana izmjena</span><h3>{localUpdateDate(UPDATE_LOG[0].date)}</h3></div></div>
      <label className="sa-field"><span>Pretraži dnevnik</span><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Npr. inventura, dozvole, vozila…"/></label>
    </section>
    {entries.map(entry=><article key={entry.date} className="sa-panel ft-update-entry">
      <div className="sa-panel-head"><div className="ft-update-date"><FireTrackIcon name="calendar"/><time dateTime={entry.date}>{localUpdateDate(entry.date)}</time></div>{entry.date===UPDATE_LOG[0].date&&<span className="sa-status sa-green">Najnovije</span>}</div>
      <div className="ft-update-body"><h3>{entry.title}</h3><ul>{entry.changes.map(change=><li key={change}>{change}</li>)}</ul></div>
    </article>)}
    {!entries.length&&<div className="sa-panel sa-empty" role="status">Nema ažuriranja koja odgovaraju pretrazi.</div>}
    <p className="sa-help">Datumi označavaju evidentirane promjene u ovoj verziji koda; nisu potvrda datuma objave na produkciji. Dnevnik se dopunjava pri razvoju aplikacije.</p>
  </main>;
}
