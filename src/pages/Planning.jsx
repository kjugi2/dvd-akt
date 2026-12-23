import {useEffect,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {Page,Panel,useExpansion,Badge,Empty,BookModal,Field,Stats,day,money} from "../components/ExpansionUI";
import {db} from "../lib/firebase";
import {createPlanningService} from "../services/planning";
import {mayView,mayEdit,mayDelete} from "./permissionsUtils";
import {CATEGORIES,PRIORITIES,PROPOSAL_STATUSES,TASK_STATUSES,basePlanningForm,taskForm,isOpenTask,overdueTask,proposalEditable,canReviewProposal,canConvertProposal,planningRows,planningStatusTone} from "./planningUtils";
import {memberName} from "./evidencijaUtils";
import FireTrackIcon from "../components/FireTrackIcon";
import "./Planning.css";

const service=createPlanningService(db);
const names=["prijedlozi","zadaci","clanovi"];
const input=(form,set,key)=>({value:form[key]??"",onChange:e=>set(f=>({...f,[key]:e.target.value}))});
const author=ctx=>ctx.session.isSuperAdmin?"SuperAdmin":ctx.session.fullName||"Član";
const optionList=list=>list.map(x=><option key={x} value={x}>{x}</option>);
const relevantDate=r=>r.createdAt?.toDate?day(r.createdAt.toDate()):"—";

function Editor({ctx,modal,close,save}){
 const task=modal.type==="task"||modal.type==="convert";
 const original=modal.row;
 const [form,setForm]=useState(()=>task?{...taskForm(original),...(modal.initialStatus?{status:modal.initialStatus}:{})}:basePlanningForm(original));
 const members=(ctx.data.clanovi||[]).slice().sort((a,b)=>memberName(a).localeCompare(memberName(b),"hr"));
 const missingAssignee=form.assigneeId&&!members.some(p=>p.id===form.assigneeId);
 return <BookModal title={modal.type==="convert"?"Pretvori prijedlog u zadatak":task?(original?"Uredi zadatak":"Novi zadatak"):(original?"Uredi prijedlog":"Novi prijedlog")} description={modal.type==="convert"?"Prijedlog će ostati sačuvan i povezan sa zadatkom.":task?"Upiši što treba napraviti ili kupiti.":"Predloži ideju, nabavu ili radove u društvu."} close={close} busy={ctx.busy} error={ctx.problem} submit={e=>{e.preventDefault();save(form);}} saveLabel={modal.type==="convert"?"Kreiraj zadatak":task?"Spremi zadatak":"Spremi prijedlog"}>
   <div className="bk-fields">
    <Field label="Naziv" required wide><input required maxLength={160} placeholder={task?"Npr. Nabaviti dvije B cijevi":"Npr. Nabava nove motorne pile"} {...input(form,setForm,"title")}/></Field>
    <Field label="Kategorija" required><select {...input(form,setForm,"category")}>{optionList(CATEGORIES)}</select></Field>
    <Field label="Prioritet"><select {...input(form,setForm,"priority")}>{optionList(PRIORITIES)}</select></Field>
    <Field label="Količina (po potrebi)"><input maxLength={80} placeholder="Npr. 2 kom" {...input(form,setForm,"quantity")}/></Field>
    <Field label="Procijenjeni ukupni trošak (€)"><input inputMode="decimal" placeholder="Npr. 120,00" {...input(form,setForm,"cost")}/></Field>
    <Field label="Opis / što je potrebno" wide><textarea rows={4} maxLength={3000} placeholder="Detalji, razlog nabave, što treba napraviti…" {...input(form,setForm,"description")}/></Field>
    {task&&<>
      <Field label="Odgovorna osoba"><select {...input(form,setForm,"assigneeId")}><option value="">Nije dodijeljeno</option>{missingAssignee&&<option value={form.assigneeId}>{original?.assigneeName||"Član više nije u popisu"}</option>}{members.map(p=><option key={p.id} value={p.id}>{memberName(p)}</option>)}</select></Field>
      <Field label="Rok izvršenja"><input type="date" {...input(form,setForm,"due")}/></Field>
      <Field label="Status"><select {...input(form,setForm,"status")}>{optionList(TASK_STATUSES)}</select></Field>
      <Field label="Napomena o izvršenju / rezultatu" wide><textarea rows={3} maxLength={2000} placeholder="Što je napravljeno, što nedostaje…" {...input(form,setForm,"completion")}/></Field>
    </>}
   </div>
 </BookModal>;
}
function DecisionEditor({ctx,row,close,save}){
 const [form,setForm]=useState({status:["Novi","Prihvaćen","Odbijen"].includes(row.status)?row.status:"Novi",decisionNote:row.decisionNote||""});
 return <BookModal title="Obrada prijedloga" description={row.title} close={close} busy={ctx.busy} error={ctx.problem} submit={e=>{e.preventDefault();save(form);}} saveLabel="Spremi odluku"><div className="bk-fields">
  <Field label="Odluka" required wide><select {...input(form,setForm,"status")}>{optionList(["Novi","Prihvaćen","Odbijen"])}</select></Field>
  <Field label="Obrazloženje / napomena" wide><textarea rows={4} maxLength={1000} {...input(form,setForm,"decisionNote")}/></Field>
 </div></BookModal>;
}
function Record({row:r,kind,ctx,open,remove,withdraw,canTaskEdit,taskById}){
 const proposal=kind==="prijedlozi",related=proposal&&r.taskId?taskById.get(r.taskId):null;
 const details=proposal?[["Predložio",r.authorName],["Datum",relevantDate(r)]]:[["Odgovorna osoba",r.assigneeName||"Nije dodijeljeno"],["Rok",r.due?day(r.due):"Nije određen"]];
 if(r.quantity)details.push(["Količina",r.quantity]);
 if(r.costCents!=null)details.push(["Procjena troška",money(r.costCents)]);
 return <article className={"plan-record"+(!proposal&&overdueTask(r)?" plan-overdue":"")}>
  <header className="plan-record-head"><div className="plan-record-icon"><FireTrackIcon name={r.category===CATEGORIES[0]?"equipment":r.category===CATEGORIES[1]?"wrench":"clipboard"} size={22}/></div>
    <div className="plan-record-title"><div className="plan-record-tags"><Badge tone={planningStatusTone(r)}>{r.status}</Badge><Badge tone={r.priority==="Hitno"?"warning":r.priority==="Visok"?"blue":"neutral"}>{r.priority}</Badge>{!proposal&&overdueTask(r)&&<Badge tone="warning">Rok prošao</Badge>}</div><h3>{r.title}</h3><span>{r.category}</span></div>
  </header>
  {r.description&&<p className="plan-description">{r.description}</p>}
  <dl className="plan-details">{details.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||"—"}</dd></div>)}</dl>
  {proposal&&r.decisionNote&&<p className="plan-note"><strong>Odluka:</strong> {r.decisionNote}</p>}
  {!proposal&&r.completion&&<p className="plan-note"><strong>Izvršenje:</strong> {r.completion}</p>}
  {proposal&&r.taskId&&<div className="plan-note"><strong>Zadatak: </strong>{ctx.canView("zadaci")?<Link to={ctx.route("zadaci",{zadatak:r.taskId})}>{related?related.title+" · "+related.status:"Otvori povezani zadatak"}</Link>:"Predan u plan zadataka"}</div>}
  {!proposal&&r.proposalId&&ctx.canView("prijedlozi")&&<div className="plan-note"><Link to={ctx.route("prijedlozi",{prijedlog:r.proposalId})}>Izvorni prijedlog člana</Link></div>}
  <footer className="plan-actions">
   {proposal&&proposalEditable(ctx.session,r)&&<><button className="bk-quiet" onClick={()=>open({type:"proposal",row:r})} disabled={ctx.busy}>Uredi svoj prijedlog</button><button className="bk-quiet" disabled={ctx.busy} onClick={()=>withdraw(r)}>Povuci</button></>}
   {proposal&&canReviewProposal(ctx.session,r)&&<button className="bk-quiet" disabled={ctx.busy} onClick={()=>open({type:"decision",row:r})}>Obradi prijedlog</button>}
   {proposal&&canConvertProposal(ctx.session,r)&&<button className="bk-primary" disabled={ctx.busy||!ctx.readyBy.clanovi} onClick={()=>open({type:"convert",row:r})}><FireTrackIcon name="plus" size={14}/> Kreiraj zadatak</button>}
   {!proposal&&canTaskEdit&&<><button className="bk-quiet" disabled={ctx.busy} onClick={()=>open({type:"task",row:r})}>Uredi / promijeni status</button>{isOpenTask(r)&&<button className="bk-primary" disabled={ctx.busy} onClick={()=>open({type:"task",row:r,complete:true})}>Označi dovršeno</button>}</>}
   {mayDelete(ctx.session,kind)&&!(r.taskId||r.proposalId)&&<button className="bk-danger" disabled={ctx.busy} onClick={()=>remove(r)}>Obriši</button>}
  </footer>
 </article>;
}
export default function Planning({kind}){
 const ctx=useExpansion(kind,names),[params,setParams]=useSearchParams(),[modal,setModal]=useState(null);
 const proposal=kind==="prijedlozi",canTaskEdit=mayEdit(ctx.session,"zadaci")&&ctx.canView("clanovi")&&ctx.readyBy.clanovi;
 const canNew=proposal?ctx.canEdit:canTaskEdit;
 const [query,setQuery]=useState(""),[category,setCategory]=useState(""),[priority,setPriority]=useState(""),[status,setStatus]=useState(()=>proposal?"":"open"),[mine,setMine]=useState(()=>params.get("moji")==="1");
 const selected=params.get(proposal?"prijedlog":"zadatak"),rows=ctx.data[kind]||[],ready=ctx.readyBy[kind];
 const taskById=new Map((ctx.data.zadaci||[]).map(r=>[r.id,r]));
 const open=m=>{ctx.setProblem("");ctx.setMessage("");setModal(m);};
 const close=()=>{if(!ctx.busy){ctx.setProblem("");setModal(null);}};
 useEffect(()=>{if(params.get("novi")&&ready&&canNew){open({type:proposal?"proposal":"task"});const p=new URLSearchParams(params);p.delete("novi");setParams(p,{replace:true});}},[params,ready,canNew]);
 const displayed=selected?rows.filter(r=>r.id===selected):planningRows(rows,{query,category,priority,status,mine,kind,uid:ctx.uid,clanId:ctx.session.clanId});
 const counts=proposal?[{label:"Novi prijedlozi",value:rows.filter(r=>r.status==="Novi").length,tone:"blue"},{label:"Prihvaćeni",value:rows.filter(r=>r.status==="Prihvaćen").length,tone:"good"},{label:"U zadacima",value:rows.filter(r=>r.status==="U zadacima").length},{label:"Ukupno",value:rows.length}]:[{label:"Za napraviti",value:rows.filter(r=>r.status===TASK_STATUSES[0]).length},{label:"U tijeku",value:rows.filter(r=>r.status===TASK_STATUSES[1]).length,tone:"blue"},{label:"Rok prošao",value:rows.filter(r=>overdueTask(r)).length,tone:"warning"},{label:"Dovršeno",value:rows.filter(r=>r.status===TASK_STATUSES[2]).length,tone:"good"}];
 const save=form=>{
  const org=ctx.orgId,uid=ctx.uid,name=author(ctx),m=modal,row=m.row;
  const action=m.type==="proposal"?()=>service.saveProposal(org,uid,name,form,row):m.type==="decision"?()=>service.decision(org,uid,row,form):m.type==="convert"?()=>service.convert(org,uid,name,row,form,ctx.data.clanovi):()=>service.saveTask(org,uid,name,form,ctx.data.clanovi,row);
  ctx.perform(action,m.type==="convert"?"Prijedlog je povezan s novim zadatkom.":"Spremljeno.",()=>setModal(null));
 };
 const remove=r=>{if(window.confirm("Trajno obrisati ovaj nepovezani zapis?"))ctx.perform(()=>service.remove(ctx.orgId,kind,r),"Zapis obrisan.");};
 const withdraw=r=>{if(window.confirm("Povući svoj prijedlog? Ostat će zabilježen kao povučen."))ctx.perform(()=>service.withdraw(ctx.orgId,ctx.uid,r),"Prijedlog je povučen.");};
 const clear=()=>{setQuery("");setCategory("");setPriority("");setStatus(proposal?"":"open");setMine(false);setParams({});};
 const openRecord=m=>open(m.complete?{...m,initialStatus:"Dovršeno"}:m);
 return <Page title={proposal?"Prijedlozi":"Zadaci i nabava"} subtitle={proposal?"Ideje članova, prijedlozi nabave i planiranih radova.":"Popis poslova, nabave, rokova i odgovornih osoba."} ctx={ctx} action={canNew&&<button className="bk-primary" disabled={!ready||ctx.busy} onClick={()=>open({type:proposal?"proposal":"task"})}><FireTrackIcon name="plus"/> {proposal?"Dodaj prijedlog":"Dodaj zadatak"}</button>}>
  {!ready?<Empty title="Evidencija se učitava ili nije dostupna."/>:<>
   <Stats stats={counts}/>
   {!proposal&&ctx.canEdit&&!canTaskEdit&&<p className="bk-warning">Za dodavanje i raspodjelu zadataka potreban je i pristup popisu članova.</p>}
   <Panel title={selected?"Povezani zapis":proposal?"Prijedlozi članova":"Plan poslova i nabave"} action={<div className="fx-actions">{ctx.canView(proposal?"zadaci":"prijedlozi")&&<Link className="fx-link" to={ctx.route(proposal?"zadaci":"prijedlozi")}>{proposal?"Zadaci i nabava":"Prijedlozi"}</Link>}{selected&&<button className="bk-quiet" onClick={clear}>Svi zapisi</button>}</div>}>
    {!selected&&<div className="plan-filters">
      <input type="search" aria-label="Pretraži evidenciju" placeholder="Pretraži naziv, opis, osobu…" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Svi statusi</option>{!proposal&&<><option value="open">Otvoreni zadaci</option><option value="overdue">Rok prošao</option></>}{optionList(proposal?PROPOSAL_STATUSES:TASK_STATUSES)}</select>
      <select aria-label="Kategorija" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Sve kategorije</option>{optionList(CATEGORIES)}</select>
      <select aria-label="Prioritet" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">Svi prioriteti</option>{optionList(PRIORITIES)}</select>
      <label className="fx-check"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/>{proposal?"Moji prijedlozi":"Moji zadaci"}</label>
    </div>}
    <div className="plan-results"><span>{displayed.length} {displayed.length===1?"zapis":"zapisa"}</span>{(query||category||priority||mine||status!==(proposal?"":"open"))&&<button className="bk-quiet" onClick={clear}>Očisti filtre</button>}</div>
    <div className="plan-grid">{displayed.map(row=><Record key={row.id} row={row} ctx={ctx} kind={kind} open={openRecord} remove={remove} withdraw={withdraw} canTaskEdit={canTaskEdit} taskById={taskById}/>)}</div>
    {!displayed.length&&<Empty title={selected?"Zapis više nije dostupan.":proposal?"Nema prijedloga u ovom prikazu.":"Nema zadataka u ovom prikazu."} action={canNew&&!selected?<button className="bk-quiet" onClick={()=>open({type:proposal?"proposal":"task"})}>{proposal?"Predloži ideju":"Dodaj zadatak"}</button>:null}/>}
   </Panel>
  </>}
  {modal&&(modal.type==="decision"?<DecisionEditor row={modal.row} ctx={ctx} close={close} save={save}/>:<Editor key={modal.type+":"+(modal.row?.id||"new")} ctx={ctx} modal={modal} close={close} save={save}/>)}
 </Page>;
}
