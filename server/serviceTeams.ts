import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and,eq,inArray,desc,gte,lt } from "drizzle-orm";
import { protectedProcedure as auth,router } from "./_core/trpc";
import { rightsFor,database,forbidden } from "./teamAccess";
import { roster as r,roll,duties as d,users,memberProfiles as profiles,memberNotifications,attendanceDeclarations as plans,highlights as h,ministryReports as reports } from "../drizzle/schema";
import { emailInput } from "../shared/access";
import { teams, reportDay, type Team } from "../shared/reports";
import { localDay } from "../shared/serviceSummary";
import { flushDuties } from "./dutyMail";

const team=z.enum(teams),id=z.number().int().positive();
const service=z.string().trim().min(1).max(120).regex(/^[^\r\n]+$/);
const session=z.object({rosterId:id,day:reportDay,service});
const available=z.enum(["Available","Unavailable","Unknown"]);
const present=z.enum(["Present","Absent","Online","Excused","Unmarked"]);
const change=z.discriminatedUnion("action",[
 z.object({action:z.literal("add"),team,email:emailInput}),
 z.object({action:z.literal("remove"),rosterId:id}),
 session.extend({action:z.literal("availability"),value:available}),
 session.extend({action:z.literal("attendance"),value:present}),
 session.extend({action:z.literal("assign"),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),task:z.string().trim().min(1).max(150).regex(/^[^\r\n]+$/)}),
 z.object({action:z.literal("close"),rosterId:id,dutyId:id,value:z.enum(["Completed","Cancelled"])})
]);
function fail(message:string):never{throw new TRPCError({code:"BAD_REQUEST",message});}
const columns={id:r.id,team:r.team,memberId:r.memberId,active:r.active,name:profiles.fullName};
export const serviceRouter=router({
 upcoming:auth.query(async({ctx})=>{
  if(!(await rightsFor(ctx.user.openId)).pastor)throw forbidden();
  return (await database()).selectDistinct({day:d.day,time:d.time,service:d.service,team:r.team})
    .from(d).innerJoin(r,eq(r.id,d.rosterId)).where(and(gte(d.day,localDay()),eq(d.status,"Assigned")))
    .orderBy(d.day,d.time).limit(8);
 }),
 mine:auth.query(async({ctx})=>{
  const db=await database();
  return db.select({duty:d,team:r.team}).from(d).innerJoin(r,eq(r.id,d.rosterId))
   .where(and(eq(r.memberId,ctx.user.id),gte(d.day,localDay()))).orderBy(d.day,d.time);
 }),
 day:auth.input(z.object({day:reportDay,scope:z.union([team,z.literal("All"),z.literal("Me")])})).query(async({ctx,input:{day,scope}})=>{
  const db=await database(),rights=await rightsFor(ctx.user.openId);
  if(scope!=="Me"&&!rights.pastor&&(scope==="All"||rights.roles[scope]!=="Leader"))throw forbidden();
  const people=await db.select(columns).from(r).innerJoin(profiles,eq(profiles.userId,r.memberId))
    .where(scope==="Me"?eq(r.memberId,ctx.user.id):scope==="All"?undefined:eq(r.team,scope)).orderBy(r.team,profiles.fullName);
  const ids=people.map(p=>p.id);
  const duties=ids.length?await db.select().from(d).where(and(eq(d.day,day),inArray(d.rosterId,ids))).orderBy(d.time,d.id):[];
  const marks=ids.length?await db.select().from(roll).where(and(eq(roll.day,day),inArray(roll.rosterId,ids))):[];
  const start=new Date(day+"T00:00:00+02:00");
  const replies=ids.length?await db.select({memberId:plans.memberId,response:plans.response}).from(plans)
    .where(and(inArray(plans.memberId,people.map(p=>p.memberId)),gte(plans.serviceDate,start),lt(plans.serviceDate,new Date(+start+86400000)))).orderBy(desc(plans.id)):[];
  const entries=scope==="Me"?[]:await db.select().from(reports).where(and(eq(reports.day,day),scope==="All"?undefined:eq(reports.team,scope))).orderBy(reports.team,reports.activity);
  const events=scope==="Me"?[]:await db.select({name:profiles.fullName,team:h.team,kind:h.kind,status:h.status}).from(h)
    .innerJoin(profiles,eq(h.memberId,profiles.userId)).where(and(eq(h.serviceDay,day),eq(h.shareAllowed,1),inArray(h.status,["Scheduled","Completed"]),scope==="All"?undefined:eq(h.team,scope)));
  return {people:people.filter(p=>p.active||duties.some(t=>t.rosterId===p.id)||marks.some(m=>m.rosterId===p.id)).map(p=>({...p,plan:replies.find(x=>x.memberId===p.memberId)?.response})),
   duties,marks,events,entries:entries.map(e=>({...e,details:JSON.parse(e.details) as Record<string,string>}))};
 }),
 change:auth.input(change).mutation(async({ctx,input})=>{
  const db=await database(),rights=await rightsFor(ctx.user.openId);
  const manages=(t:string)=>rights.pastor||rights.roles[t as Team]==="Leader";
  await db.transaction(async tx=>{
   if(input.action==="add"){
    if(!manages(input.team))throw forbidden();
    const matches=await tx.select({id:users.id,method:users.loginMethod,open:users.openId}).from(users)
     .innerJoin(profiles,eq(users.id,profiles.userId)).where(and(eq(users.email,input.email),eq(users.membership,"worker")));
    const verified=matches.filter(x=>x.open.startsWith("ghop:")&&x.method?.startsWith("otp:"));
    if(verified.length!==1)fail("Ask the member to verify this email and complete My profile first.");
    await tx.insert(r).values({team:input.team,memberId:verified[0].id}).onDuplicateKeyUpdate({set:{active:1}});
    return;
   }
   const [person]=await tx.select().from(r).where(eq(r.id,input.rosterId)).for("update");
   if(!person||(!manages(person.team)&&!(input.action==="availability"&&person.memberId===ctx.user.id)))throw forbidden();
   const rosterId=person.id;
   if(input.action==="close"){
    const [duty]=await tx.select().from(d).where(and(eq(d.id,input.dutyId),eq(d.rosterId,rosterId))).for("update");
    if(!duty||duty.status!=="Assigned")fail("This duty is no longer open.");
    if(input.value==="Completed"&&duty.day>localDay())fail("Mark completion on or after the service day.");
    await tx.update(d).set({status:input.value,...(input.value==="Cancelled"?{mail:"Queued",retryAt:0}:{})}).where(eq(d.id,duty.id));
    if(input.value==="Cancelled")await tx.insert(memberNotifications).values({memberId:person.memberId,title:"Duty cancelled",body:duty.day+" · "+duty.service+" · "+duty.task});
    return;
   }
   if(!person.active)throw forbidden();
   if(input.action==="remove"){
    const pending=await tx.select().from(d).where(and(eq(d.rosterId,rosterId),gte(d.day,localDay()),eq(d.status,"Assigned"))).limit(1);
    if(pending.length)fail("Cancel or complete outstanding duties from today onwards first.");
    await tx.update(r).set({active:0}).where(eq(r.id,rosterId));return;
   }
   const {day,service}=input;
   if(input.action==="assign"){
    if(day<localDay())fail("Choose today or a future date.");
    const [mark]=await tx.select().from(roll).where(and(eq(roll.rosterId,rosterId),eq(roll.day,day),eq(roll.service,service)));
    if(mark?.availability==="Unavailable")fail("This member is unavailable.");
    const duplicate=await tx.select().from(d).where(and(eq(d.rosterId,rosterId),eq(d.day,day),eq(d.service,service),eq(d.time,input.time),eq(d.task,input.task),inArray(d.status,["Assigned","Completed"]))).limit(1);
    if(duplicate.length)fail("This duty is already recorded.");
    await tx.insert(d).values({rosterId,day,service,time:input.time,task:input.task});
    await tx.insert(memberNotifications).values({memberId:person.memberId,title:person.team+" duty",body:[day,input.time,service,input.task].join(" · ")});
    return;
   }
   if(input.action==="attendance"&&day>localDay())fail("Record actual attendance on or after the service day.");
   const patch=input.action==="attendance"?{attendance:input.value}:{availability:input.value};
   await tx.insert(roll).values({rosterId,day,service,...patch}).onDuplicateKeyUpdate({set:patch});
  });
  if(input.action==="assign"||input.action==="close")void flushDuties();
  return true;
 })
});
