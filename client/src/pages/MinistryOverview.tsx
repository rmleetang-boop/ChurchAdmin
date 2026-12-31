import { ArrowUpRight, ClipboardList, CalendarCheck, Users, HeartHandshake, Coins, Printer } from "lucide-react";
import { attendanceCount, fields, moneyFields, numberFields, teams, weekOf, type Team } from "@shared/reports";
import { PulseChart, PulseRing } from "./ReportPulse";

const focus: Record<Team,string[]> = {
  Finance:["Allocation purpose","Allocation destination","Receipts category"],
  Attendance:["Service or gathering","Comments"],
  Usher:["Duty positions","Service observations"],
  Cleaning:["Areas completed","Supplies needed"],
  Choir:["Repertoire","Rehearsal and performance"],
  Charity:["Distribution activity","Items distributed","Outstanding needs"],
  Fundraising:["Campaign or event","Fundraising activities"],
  Youth:["Meeting focus","Activities","Next meeting"],
  Men:["Meeting focus","Activities","Next meeting"],
  Women:["Meeting focus","Activities","Next meeting"],
  Media:["Equipment used","Technical issues"],
  Hospitality:["Welcome activities","Follow-up required"],
  Intercessor:["Prayer programme","Teaching focus"],
  "Sunday School":["Lesson","Teacher","Homework"],
  Moderation:["Programme","Moderator"]
};
type Entry = {team:string;day:string;activity:string;received:number;spent:number;
  needs?:string|null;next?:string|null;details:Record<string,string>};
type Props = {rows:Entry[];team?:Team;month:string;name:string;role:string;drafts:number;
  currency:(amount:number)=>string;enter?:()=>void;manage:boolean;day:string;compare:()=>void;open:()=>void};

export default function MinistryOverview({rows,team,month,name,role,drafts,currency,enter,manage,day,compare,open}:Props) {
  const [year,m] = month.split("-").map(Number);
  const weeks = [...new Set(Array.from({length:new Date(Date.UTC(year,m,0)).getUTCDate()},
    (_,i)=>weekOf(month+"-"+String(i+1).padStart(2,"0"))))];
  const counts = weeks.map(w=>rows.filter(r=>weekOf(r.day)===w).length);
  const reported = new Set(rows.map(r=>r.team));
  const money = team ? rows : rows.filter(r=>r.team==="Finance");
  const received = money.reduce((sum,r)=>sum+r.received,0);
  const spent = money.reduce((sum,r)=>sum+r.spent,0);
  const actions = rows.filter(r=>r.needs || r.next);
  const metrics: {label:string;value:string|number;icon:typeof Coins}[] = [
    {label:"Reports submitted",value:rows.length,icon:ClipboardList}
  ];
  if (!team || ["Usher","Attendance"].includes(team))
    metrics.push({label:"Attendance recorded",value:rows.filter(r=>r.team===(team||"Attendance")).reduce((s,r)=>s+attendanceCount(r.details),0),icon:Users});
  if (team && team!=="Finance") for (const field of fields[team]) {
    if (!numberFields.has(field) && !moneyFields.has(field)) continue;
    const values = rows.flatMap(r=>r.details[field] ? [Number(r.details[field])] : []);
    const cash = moneyFields.has(field);
    const sum = values.reduce((s,v)=>s+(cash?Math.round(v*100):v),0);
    metrics.push({label:field,value:!values.length?"—":cash?currency(sum):sum,icon:cash?Coins:Users});
  }
  if (!team || team==="Finance") {
    metrics.push({label:team?"Receipts":"Finance receipts",value:currency(received),icon:Coins},
      {label:team?"Expenses":"Finance expenses",value:currency(spent),icon:Coins});
    if(team) metrics.push({label:"Net movement",value:currency(received-spent),icon:Coins});
  }
  if(metrics.length<4) metrics.push({label:"Days reported",value:new Set(rows.map(r=>r.day)).size,icon:CalendarCheck});
  if(metrics.length<4) metrics.push({label:"Reports with follow-up",value:actions.length,icon:HeartHandshake});
  if(metrics.length<4) metrics.push({label:"Weeks reported",value:counts.filter(Boolean).length,icon:CalendarCheck});
  const latest = rows[0];
  const highlights = team && latest ? focus[team].filter(k=>latest.details[k]) : [];
  const missing = teams.filter(t=>!reported.has(t));
  const services = "/services?team="+encodeURIComponent(team||"All")+"&day="+day+"&report=1";
  const period = new Date(month+"-01T12:00:00Z").toLocaleDateString("en-ZA",{month:"long",year:"numeric"});
  return <div className="ministry-overview">
    <div className="mo-utility"><span>{team?"Department overview":"Pastoral dashboard"} · {period}</span>
      <button onClick={()=>window.print()}><Printer size={16}/> Print report</button></div>
    <section className="mo-greeting">
      <div><p>{team?role:"Welcome back"}</p><h1>{team||name}<span>.</span></h1>
        <p>{team?"Department dashboard":"God’s House of Prayer Ministries"} · {period}</p></div>
      <PulseRing label={team?"WEEKS":"DEPARTMENTS"} count={team?counts.filter(Boolean).length:reported.size} total={team?weeks.length:teams.length}/>
    </section>
    <section className="mo-chart"><strong>Reports by week</strong>
      <PulseChart compact values={counts}/>
      <div>{counts.map((count,i)=><span key={i}>W{i+1} · <b>{count}</b></span>)}</div>
    </section>
    <section className="mo-metrics">{metrics.map(({label,value,icon:Icon})=><article key={label}>
      <Icon size={19}/><strong>{value}</strong><span>{label}</span></article>)}</section>
    <section className="mo-panels">
      <article><small>{team?"Latest submission":"Finance · Net movement"}</small>
        <h2>{team ? latest?.activity || "No submitted reports" : currency(received-spent)}</h2>
        {team && latest && <p>{latest.day}</p>}
        {team && highlights.map(k=><p key={k}><b>{k}</b> · {latest.details[k]}</p>)}
        {team==="Finance" && <p>Allocated · {currency(rows.reduce((s,r)=>s+Math.round(Number(r.details["Amount allocated"]||0)*100),0))}</p>}
        {!team && <><p>{reported.size} of {teams.length} departments have reported.</p><progress value={reported.size} max={teams.length}/></>}
        {team && team!=="Finance" && (received!==0 || spent!==0) && <p>Received {currency(received)} · Spent {currency(spent)} · Net {currency(received-spent)}</p>}
        {!team && <button onClick={compare}>Compare departments <ArrowUpRight size={16}/></button>}
      </article>
      <article><small>{team?"Next steps":"Pastoral follow-up"}</small>
        <h2>{drafts ? drafts+" awaiting submission" : actions.length ? "Follow-up requested" : "Reporting status"}</h2>
        {actions.length ? actions.slice(0,2).map((r,i)=><p key={i}><b>{team?r.day:r.team}</b> · {r.needs || r.next}</p>) :
          <p>{team ? rows.length?"No needs or next actions recorded.":"No reports submitted for this month." : missing.length? "Awaiting reports from "+missing.slice(0,3).join(", ")+(missing.length>3?" and "+(missing.length-3)+" more.":"."):"All departments have reported."}</p>}
        <a href={drafts?"#drafts":"#weekly"}>{drafts?"Review drafts":"See weekly reports"} →</a>
      </article>
    </section>
    <div className="mo-actions">
      {enter && <button onClick={enter}>Enter a report <ArrowUpRight size={16}/></button>}
      {manage && <><a href={services}>Service report ↗</a><a href="/permissions">Role assignments ↗</a></>}
      <a href="#weekly">Weekly reports ↓</a>
      <button onClick={open}>Workspaces ↗</button>
    </div>
  </div>;
}
