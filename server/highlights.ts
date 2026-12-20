import { and, asc, desc, eq, inArray, count } from "drizzle-orm";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { highlights as h, memberProfiles, memberNotifications } from "../drizzle/schema";
import { requestInput, reviewStates, route } from "../shared/highlights";
import { protectedProcedure, router } from "./_core/trpc";
import { database, forbidden, rightsFor } from "./teamAccess";

async function departments(openId:string) {
  const access = await rightsFor(openId);
  return (["Moderation","Hospitality"] as const).filter(team =>
    access.pastor || access.roles[team] === "Leader");
}
const id = z.number().int().positive();
const conflict = () => new TRPCError({code:"CONFLICT",message:"This request has changed. Refresh to see its current status."});

export const highlightsRouter = router({
  count: protectedProcedure.query(async ({ctx})=>{
    const teams = await departments(ctx.user.openId);
    if (!teams.length) return null;
    const [row] = await (await database()).select({total:count()}).from(h)
      .where(and(inArray(h.team,teams),eq(h.status,"New")));
    return row.total;
  }),
  mine: protectedProcedure.query(async ({ctx})=>
    (await database()).select().from(h).where(eq(h.memberId,ctx.user.id)).orderBy(desc(h.id))),
  submit: protectedProcedure.input(requestInput).mutation(async ({ctx,input})=>{
    const memberId = ctx.user.id;
    const team = route(input.kind);
    await (await database()).transaction(async tx=>{
      const [profile] = await tx.select({id:memberProfiles.userId}).from(memberProfiles)
        .where(eq(memberProfiles.userId,memberId)).for("update");
      if (!profile) throw forbidden();
      const [duplicate] = await tx.select({id:h.id}).from(h).where(and(
        eq(h.memberId,memberId),eq(h.kind,input.kind),eq(h.serviceDay,input.serviceDay),
        inArray(h.status,["New","Reviewing","Scheduled"]))).for("update");
      if (duplicate) throw new TRPCError({code:"CONFLICT",message:"You already have a request for this occasion and date."});
      await tx.insert(h).values({...input,team,memberId,shareAllowed:input.shareAllowed?1:0});
    });
    return team;
  }),
  withdraw: protectedProcedure.input(id).mutation(async ({ctx,input})=>{
    const [result] = await (await database()).update(h).set({status:"Withdrawn",note:"",shareAllowed:0})
      .where(and(eq(h.memberId,ctx.user.id),eq(h.id,input),inArray(h.status,["New","Reviewing","Scheduled"])));
    if (!result.affectedRows) throw conflict();
  }),
  inbox: protectedProcedure.query(async ({ctx})=>{
    const teams = await departments(ctx.user.openId);
    if (!teams.length) throw forbidden();
    return (await database()).select({id:h.id,name:memberProfiles.fullName,phone:memberProfiles.phone,
      team:h.team,kind:h.kind,serviceDay:h.serviceDay,note:h.note,shareAllowed:h.shareAllowed,status:h.status})
      .from(h).innerJoin(memberProfiles,eq(memberProfiles.userId,h.memberId))
      .where(and(inArray(h.team,teams),inArray(h.status,["New","Reviewing","Scheduled"])))
      .orderBy(asc(h.serviceDay),asc(h.id));
  }),
  review: protectedProcedure.input(z.object({id,status:z.enum(reviewStates)})).mutation(async ({ctx,input})=>{
    const teams = await departments(ctx.user.openId);
    if (!teams.length) throw forbidden();
    await (await database()).transaction(async tx=>{
      const [job] = await tx.select().from(h).where(and(eq(h.id,input.id),inArray(h.team,teams))).for("update");
      if (!job) throw forbidden();
      const stages = ["New","Reviewing","Scheduled","Completed"];
      if (!stages.slice(0,3).includes(job.status) || (input.status!=="Declined" &&
          stages.indexOf(input.status)<=stages.indexOf(job.status))) throw conflict();
      await tx.update(h).set({status:input.status}).where(eq(h.id,job.id));
      await tx.insert(memberNotifications).values({memberId:job.memberId,type:"event",
        title:job.team+" · "+job.kind,body:job.serviceDay+" — "+input.status});
    });
  }),
});
