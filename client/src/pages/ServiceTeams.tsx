import {useState} from "react";
import {trpc} from "@/lib/trpc";
import {teams,type Team} from "@shared/reports";
import {type Rights} from "@shared/access";
import {localDay,sunday,totals} from "@shared/serviceSummary";
import type {inferRouterOutputs} from "@trpc/server";
import type {AppRouter} from "../../../server/routers";
import "./services.css";

type Board=inferRouterOutputs<AppRouter>["service"]["day"];
type Scope=Team|"All"|"Me";
const cash=(n:number)=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR"}).format(n/100);
const fmt=(s:string)=>new Date(s+"T12:00:00Z").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const options=["Sunday service","Prayer meeting","Bible study","Department meeting","Sunday School class","Choir rehearsal"];
const slot=(s:string)=>s.trim().toLowerCase();
const reply=(p?:string)=>p==="not_attending"?"Unable to attend":p==="attending"?"Attending":p==="online"?"Online":"No response";
export function DailyReport({data,scope,day}:{data:Board;scope:Scope;day:string}){
 const all=scope==="All",sum=totals(data.entries,all);
 const list=all?teams:teams.filter(t=>t===scope);
 const missing=list.filter(t=>!data.entries.some(e=>e.team===t&&e.status==="submitted"));
 const duties=data.duties.filter(t=>t.status!=="Cancelled");
 const present=new Set(data.marks.filter(m=>m.attendance==="Present").map(m=>data.people.find(p=>p.id===m.rosterId)?.memberId));
 return <section className="daily">
  <h2>{sunday(day)===day?"Sunday report":"Service report"} · {all?"All departments":scope}</h2>
  <p>{fmt(day)} · Updated automatically from saved records</p>
  <div className="report-kpis">
  <div><small>Team members present</small><strong>{present.size}</strong></div>
  <div><small>Duties completed</small><strong>{duties.filter(t=>t.status==="Completed").length} / {duties.length}</strong></div>
  <div><small>Reports submitted</small><strong>{sum.count}</strong></div>
  <div><small>Attendance recorded</small><strong>{sum.attendance??"—"}</strong></div>
  <div><small>{all?"Finance":"Department"} receipts</small><strong>{sum.hasMoney?cash(sum.received):"—"}</strong></div>
  <div><small>Expenses</small><strong>{sum.hasMoney?cash(sum.spent):"—"}</strong></div>
  <div><small>Net movement</small><strong>{sum.hasMoney?cash(sum.received-sum.spent):"—"}</strong></div>
  </div>
  <p>{sum.drafts} drafts excluded from totals. {all?"Church totals use Attendance and Finance only.":""}</p>
  {missing.length>0&&<p><b>Awaiting submission</b> · {missing.join(", ")}</p>}
  {list.map(t=>{
   const people=data.people.filter(p=>p.team===t),entries=data.entries.filter(e=>e.team===t),events=data.events.filter(e=>e.team===t);
   if(!people.length&&!entries.length&&!events.length)return null;
   return <article key={t} className="report-card">
    <h2>{t}</h2>
    {people.map(p=>{
     const jobs=data.duties.filter(j=>j.rosterId===p.id),marks=data.marks.filter(m=>m.rosterId===p.id);
     const services=Array.from(new Set([...jobs,...marks].map(x=>slot(x.service))));
     if(!services.length&&!p.plan)return null;
     return <div className="roll-line" key={p.id}><b>{p.name}</b> · RSVP {reply(p.plan)}
      {services.map(s=>{
       const m=marks.find(x=>slot(x.service)===s),items=jobs.filter(j=>slot(j.service)===s);
       return <div key={s}>{m?.service||items[0]?.service} · {m?.availability??"Unknown"} · <b>{m?.attendance??"Unmarked"}</b>
       {items.map(j=><div key={j.id}>{j.time} · {j.task} · <b>{j.status}</b></div>)}</div>;
      })}</div>;
    })}
    {events.map((e,i)=><p key={i}>{e.kind} · {e.name} · {e.status}</p>)}
    {entries.map(e=><div key={e.key} className="roll-line">
     <b>{e.activity} · {e.details["Service time"]} · {e.status}</b>
     <div>Received {cash(e.received)} · Spent {cash(e.spent)}</div>
     {Object.entries(e.details).map(([k,v])=>v&&<div key={k}><b>{k}</b> · {v}</div>)}
     {e.needs&&<div>Needs · {e.needs}</div>}{e.next&&<div>Next action · {e.next}</div>}
    </div>)}
   </article>;
  })}
  <button className="no-print" onClick={()=>window.print()}>Print or save PDF</button>
 </section>;
}

export default function ServiceTeams({rights}:{rights:Rights}){
 const args=new URLSearchParams(window.location.search),today=localDay();
 const scopes:Scope[]=[...(rights.pastor?["All" as const]:[]),...teams.filter(t=>rights.pastor||rights.roles[t]==="Leader"),"Me"];
 const [scope,setScope]=useState<Scope>(scopes.find(s=>s===args.get("team"))??scopes[0]);
 const param=args.get("day")||"";
 const [day,setDay]=useState(/^\d{4}-\d\d-\d\d$/.test(param)&&Number.isFinite(Date.parse(param))?param:sunday(today));
 const [view,setView]=useState(args.get("report")==="1");
 const [service,setService]=useState("Sunday service");
 const [notice,setNotice]=useState("");
 const mine=trpc.service.mine.useQuery(undefined,{refetchInterval:30000});
 const query=trpc.service.day.useQuery({day,scope},{refetchInterval:20000});
 const utils=trpc.useUtils();
 const save=trpc.service.change.useMutation({onSuccess:async()=>{await utils.service.invalidate();}});
 const data=query.data;
 const me=scope==="Me",report=!me&&(view||scope==="All");
 const jump=(s:Scope,date:string,activity:string)=>{setScope(s);setDay(date);setService(activity);setNotice("");setView(false);save.reset();};
 async function change(input:Parameters<typeof save.mutateAsync>[0],form?:HTMLFormElement){
  setNotice("");
  try{await save.mutateAsync(input);form?.reset();setNotice(input.action==="assign"?"Duty saved. Email queued.":input.action==="add"?"Member added to the team.":"Saved.");}catch{document.querySelector(".team-error")?.scrollIntoView({block:"center"});}
 }
 const choices=Array.from(new Set([...options,...(data?.entries??[]).map(e=>e.activity),...(data?.duties??[]).map(d=>d.service),...(data?.marks??[]).map(d=>d.service)]));
 return <div className="svc">
  <div className="no-print">
   <h1>Service teams</h1>
   {!!mine.data?.length&&<section className="report-card"><h2>My upcoming duties</h2>{mine.data.map(({duty:j,team})=><button key={j.id} onClick={()=>jump("Me",j.day,j.service)}>{j.day} · {j.time} · {team} · {j.task} · {j.status}</button>)}</section>}
   <div className="report-grid">
    <label>Team<select value={scope} onChange={e=>jump(e.target.value as Scope,day,service)}>{scopes.map(s=><option key={s} value={s}>{s==="Me"?"My teams":s==="All"?"All departments":s}</option>)}</select></label>
    <label>Service date<input type="date" value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setNotice("");}}}/></label>
   </div>
   <div className="svc-actions"><button onClick={()=>setDay(sunday(today,-1))}>This past Sunday</button><button onClick={()=>setDay(sunday(today))}>Upcoming Sunday</button>
   {!me&&scope!=="All"&&<button onClick={()=>setView(!view)}>{report?"Back to roster":"Automatic report"}</button>}</div>
   {save.error&&<p role="alert" className="team-error">{save.error.message}</p>}{notice&&<p role="status">{notice}</p>}
  </div>
  {query.isError?<p role="alert">Could not load this team. Check access and refresh.</p>:!data?<p>Loading team…</p>:report?<DailyReport data={data} day={day} scope={scope}/>:<>
   {!me&&scope!=="All"&&<form className="report-card" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void change({action:"add",team:scope,email:String(new FormData(form).get("email"))},form);}}>
    <h2>{scope} roster</h2><p>Add a registered member by email. Report permissions stay separate.</p>
    <label>Member email<input name="email" required type="email" /></label><button disabled={save.isPending}>Add member</button>
   </form>}
   <label>Service or activity<input list="services" value={service} maxLength={120} onChange={e=>setService(e.target.value)}/></label>
   <datalist id="services">{choices.map(c=><option key={c}>{c}</option>)}</datalist>
   <p>{fmt(day)} · South African time</p><p>Choose a service above before marking availability or attendance. The day RSVP is the member’s general attendance plan.</p>
   {!data.people.length&&<p>{me?"Ask your leader to add your registered email to the team.":"No members on this roster yet."}</p>}
   {data.people.map(p=>{
    const record={rosterId:p.id,day,service:service.trim()};
    const mark=data.marks.find(m=>m.rosterId===p.id&&slot(m.service)===slot(service));
    const jobs=data.duties.filter(d=>d.rosterId===p.id);
    const blocked=save.isPending||!record.service||!p.active;
    return <section className="report-card" key={[scope,day,p.id].join("-")}>
     <h2>{p.name} · {p.team}{!p.active?" (former member)":""}</h2><p>Day RSVP · {reply(p.plan)}</p>
     <div className="report-grid">
     <label>Availability<select disabled={blocked} value={mark?.availability??"Unknown"} onChange={e=>void change({...record,action:"availability",value:e.target.value as "Available"|"Unavailable"|"Unknown"})}>{["Unknown","Available","Unavailable"].map(x=><option key={x}>{x}</option>)}</select></label>
     {!me&&<label>Actual attendance<select disabled={blocked||day>today} value={mark?.attendance??"Unmarked"} onChange={e=>void change({...record,action:"attendance",value:e.target.value as "Present"|"Absent"|"Excused"|"Online"|"Unmarked"})}>{["Unmarked","Present","Absent","Online","Excused"].map(x=><option key={x}>{x}</option>)}</select></label>}
     </div>
     {jobs.map(j=><div key={j.id} className="roll-line"><b>{j.time} · {j.service} · {j.task}</b><div>{j.status}{!me&&" · Email "+j.mail}</div>
      {slot(j.service)!==slot(service)?<button onClick={()=>setService(j.service)}>Select this service</button>:!me&&j.status==="Assigned"&&<>
      <button disabled={day>today||save.isPending} onClick={()=>void change({action:"close",rosterId:p.id,dutyId:j.id,value:"Completed"})}>Mark complete</button>
      <button disabled={save.isPending} onClick={()=>{if(window.confirm("Cancel this duty and notify the member?"))void change({action:"close",rosterId:p.id,dutyId:j.id,value:"Cancelled"});}}>Cancel duty</button></>}</div>)}
     {!me&&!!p.active&&<>
      {day>=today&&<form onSubmit={e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);void change({...record,action:"assign",time:String(f.get("time")),task:String(f.get("task"))},form);}}>
       <div className="report-grid"><label>Duty time<input required type="time" name="time"/></label><label>Responsibility<input required name="task" maxLength={150} placeholder="Sunday announcements"/></label></div>
       <button disabled={blocked||mark?.availability==="Unavailable"}>Assign and email</button>
      </form>}
      <button className="remove" disabled={save.isPending} onClick={()=>{if(window.confirm("Remove from this roster? Past duties and reports are retained."))void change({action:"remove",rosterId:p.id});}}>Remove from team</button>
     </>}
    </section>;
   })}
  </>}
 </div>;
}
