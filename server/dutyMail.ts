import { and, eq, lte } from "drizzle-orm";
import { duties, roster, users, memberProfiles } from "../drizzle/schema";
import { getDb } from "./db";
import { localDay } from "../shared/serviceSummary";

type Job={email:string;name:string;team:string;task:string;day:string;time:string;service:string;status:string};
export function message(job:Job){
 const title=job.status==="Cancelled"?"Duty cancelled":"Your service assignment";
 const date=new Date(job.day+"T12:00:00Z").toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
 const lines=["Hello "+job.name+",",job.team+" · "+job.service,date+" at "+job.time+" SAST",job.task,
 job.status==="Cancelled"?"You are no longer scheduled for this duty.":"Please sign in to confirm your availability or let your leader know if you cannot serve."];
 const escape=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const url="https://ghop-admin.fly.dev/services?team=Me&day="+job.day;
 const footer="Prayer · Worship · Power · Purpose";
 return {from:"GHOP Ministry <noreply@ghopministry.online>",to:[job.email],
 subject:"GHOP | "+title+" · "+date,
 text:[title,...lines,url,footer,"Isaiah 56:7"].join("\n"),
 html:'<div style="background:#f1f5fb;padding:20px;font:17px/1.55 Arial;color:#062e61"><div style="max-width:540px;background:white;margin:auto;padding:24px;border-top:5px solid #d9a336"><img width="74" alt="GHOP" src="https://ghop-admin.fly.dev/ghop-emblem.png"><br>God’s House of Prayer Ministries<h2>'+title+'</h2>'+lines.map(s=>'<p>'+escape(s)+'</p>').join("")+'<a style="display:inline-block;background:#062e61;color:white;padding:12px 16px;border-radius:6px" href="'+escape(url)+'">Open service team</a><p><b>'+footer+'</b></p><i>“For My house shall be called a house of prayer for all nations.”</i> Isaiah 56:7</div></div>'};
}

let running=false;
export async function flushDuties(){
 const key=process.env.RESEND_API_KEY;
 if(running||!key||process.env.NODE_ENV!=="production") return;
 running=true;
 try{
  const db=await getDb(); if(!db)return;
  for(let i=0;i<25;i++){
   const job=await db.transaction(async tx=>{
    const now=Math.floor(Date.now()/1000);
    const [d]=await tx.select().from(duties).where(and(eq(duties.mail,"Queued"),lte(duties.retryAt,now))).orderBy(duties.retryAt,duties.id).limit(1).for("update");
    if(!d)return;
    const [person]=await tx.select({team:roster.team,email:users.email,name:memberProfiles.fullName})
     .from(roster).innerJoin(users,eq(users.id,roster.memberId)).innerJoin(memberProfiles,eq(users.id,memberProfiles.userId)).where(eq(roster.id,d.rosterId));
    if(!person?.email || d.day<localDay()||d.status==="Completed"){
     await tx.update(duties).set({mail:"Skipped"}).where(eq(duties.id,d.id));return null;
    }
    await tx.update(duties).set({retryAt:now+120}).where(eq(duties.id,d.id));
    return {...d,...person,email:person.email};
   });
   if(job===undefined)break;
   if(!job)continue;
   const response=await fetch("https://api.resend.com/emails",{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"ghop-duty-"+job.id+"-"+job.status},
    body:JSON.stringify(message(job))});
   if(!response.ok){console.warn("GHOP duty email queued for retry",response.status);continue;}
   await db.update(duties).set({mail:"Sent"}).where(and(eq(duties.id,job.id),eq(duties.status,job.status)));
  }
 }catch{console.warn("GHOP duty mail interrupted, will retry");}finally{running=false;}
}
