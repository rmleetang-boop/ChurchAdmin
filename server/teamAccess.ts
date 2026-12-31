import { randomUUID, createHash, createHmac } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, like, isNull } from "drizzle-orm";
import { z } from "zod";
import { departmentRequests as requests, roster, memberNotifications, users, memberProfiles, ministryAccess, reportShares } from "../drizzle/schema";
import {
  assignment,
  emailInput,
  canDelegate,
  principals,
  setupPlan,
  roles,
  type Role,
  type Rights,
} from "../shared/access";
import { teams, type Team } from "../shared/reports";
import { designation } from "./designatedAccounts";
import { getUserByOpenId, getDb } from "./db";
import { protectedProcedure, router } from "./_core/trpc";

export const forbidden = () => new TRPCError({ code: "FORBIDDEN" });
export async function database() {
  const db = await getDb();
  if (!db)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "The church database connection is pending.",
    });
  return db;
}
export async function dashboardGrants() {
  return (await database()).select().from(reportShares);
}
export async function rightsFor(openId: string): Promise<Rights> {
  const rows = await (await database())
    .select()
    .from(ministryAccess)
    .where(eq(ministryAccess.openId, openId));
  const designated = openId.startsWith("ghop:") ? designation(await getUserByOpenId(openId)) : undefined;
  const rights: Rights = { pastor: designated === "Apostle Daniel Katching" || designated === "Pastor Phiwe", roles: {} };
  for (const row of rows) {
    if ((principals.some(p => p === row.scope) || row.scope === "Pastor Pway" || row.scope === "Pastor Daniel" || row.scope === "Apostle Daniel Kaching") && row.role === "Principal")
      rights.pastor = true;
    if (teams.includes(row.scope as Team) && roles.includes(row.role as Role))
      rights.roles[row.scope as Team] = row.role as Role;
  }
  return rights;
}
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
async function workers(email?:string){
  const rows=await (await database()).select({email:users.email,name:memberProfiles.fullName,account:users.name})
    .from(users).leftJoin(memberProfiles,eq(users.id,memberProfiles.userId))
    .where(and(eq(users.membership,"worker"), like(users.openId,"ghop:%"),
      like(users.loginMethod,"otp:%"),email?eq(users.email,email):undefined)).orderBy(memberProfiles.fullName);
  return rows.flatMap(w=>w.email?[{email:w.email,name:w.name||w.account||"Profile incomplete"}]:[]);
}
export async function requireWorker(email:string){
  if((await workers(email)).length!==1) throw new TRPCError({code:"BAD_REQUEST",message:"Choose a registered church worker with a verified email."});
}
// A fresh assignment UUID is the nonce. Keep only the digest in the database.
export function privateCode(id:string,email:string,scope:string,role:string){
  const key=process.env.JWT_SECRET;
  if(!key||key.length<32)throw new TRPCError({code:"PRECONDITION_FAILED",message:"Invitation service unavailable."});
  return createHmac("sha256",key).update(JSON.stringify(["ghop.invite.v2",id,email,scope,role])).digest("hex").slice(0,12);
}
function invite(
  scope: string,
  email: string,
  role: string,
  id = randomUUID() as string
) {
  const code = role==="Principal"? randomUUID().replaceAll("-","")+randomUUID().replaceAll("-","").slice(0,16) : privateCode(id,email,scope,role);
  return {
    record: { id, scope, email, role, openId: null, invitation: hash(code) },
    code,
    email,
    scope,
  };
}
const publicTicket = ({
  email,
  scope,
  code,
}: {
  email: string;
  scope: string;
  code: string;
}) => ({ email, scope, code });
const owner = (openId: string) =>
  Boolean(openId) && process.env.OWNER_OPEN_ID === openId;
export const accessRouter = router({
  myDepartments: protectedProcedure.query(async ({ctx}) => {
    const db = await database();
    const memberId = ctx.user.id;
    const pending = await db.select().from(requests).where(eq(requests.memberId,memberId));
    const listed = await db.select().from(roster).where(and(eq(roster.memberId,memberId),eq(roster.active,1)));
    const access = ctx.user.email ? await db.select().from(ministryAccess)
      .where(eq(ministryAccess.email,ctx.user.email)) : [];
    return teams.map(team => {
      const role = access.find(a => a.scope === team);
      const request = pending.find(r => r.team === team);
      const member = listed.some(r => r.team === team);
      if (role) return {team,locked:true,label:role.openId ? role.role : role.role+" · Claim your invitation"};
      if (request?.status === "pending") return {team,locked:true,label:"Awaiting review"};
      if (member) return {team,locked:true,label:"Team member"};
      return {team,locked:false,label:request?.status === "declined" ? "Declined · Request again" : ""};
    });
  }),
  requests: protectedProcedure.query(async ({ctx}) => {
    if (!(await rightsFor(ctx.user.openId)).pastor) throw forbidden();
    return (await database()).select({id:requests.id,team:requests.team,requestedAt:requests.requestedAt,
      name:memberProfiles.fullName,email:users.email})
      .from(requests).innerJoin(users,eq(requests.memberId,users.id))
      .innerJoin(memberProfiles,eq(requests.memberId,memberProfiles.userId))
      .where(eq(requests.status,"pending")).orderBy(requests.requestedAt);
  }),
  review: protectedProcedure.input(z.object({
    id:z.string().uuid(), decision:z.enum(["Decline","Team member",...roles] as const),
  })).mutation(async ({ctx,input}) => {
    if (!(await rightsFor(ctx.user.openId)).pastor) throw forbidden();
    return (await database()).transaction(async tx => {
      const [request] = await tx.select().from(requests).where(eq(requests.id,input.id)).for("update");
      if (!request || request.status !== "pending" || !teams.includes(request.team as Team))
        throw new TRPCError({code:"CONFLICT",message:"This request is no longer pending."});
      const {team,memberId} = request;
      const approved = input.decision !== "Decline";
      const tickets: ReturnType<typeof publicTicket>[] = [];
      if (approved) {
        const [person] = await tx.select().from(users).where(eq(users.id,memberId)).for("update");
        if (!person?.email || !person.loginMethod?.startsWith("otp:") || !person.openId.startsWith("ghop:"))
          throw new TRPCError({code:"BAD_REQUEST",message:"A verified church account is required."});
        const email = emailInput.parse(person.email);
        const [existing] = await tx.select().from(ministryAccess)
          .where(and(eq(ministryAccess.scope,team),eq(ministryAccess.email,email))).for("update");
        if (existing && existing.role !== input.decision)
          throw new TRPCError({code:"CONFLICT",message:"This person already has a role. Choose the existing role or manage it in Team access."});
        if (input.decision !== "Team member" && !existing) {
          const ticket = invite(team,email,input.decision);
          await tx.insert(ministryAccess).values(ticket.record);
          tickets.push(publicTicket(ticket));
        }
        await tx.update(users).set({membership:"worker"}).where(eq(users.id,memberId));
        await tx.insert(roster).values({team,memberId,active:1}).onDuplicateKeyUpdate({set:{active:1}});
      }
      await tx.update(requests).set({status:approved?"approved":"declined",reviewedBy:ctx.user.id,
        reviewedAt:new Date(),assignedRole:approved?input.decision:null}).where(eq(requests.id,input.id));
      await tx.insert(memberNotifications).values({memberId,type:"system",title:team+" membership",
        body:approved ? "Confirmed as "+input.decision+" in "+team+"."+
          (tickets.length?" Ask your administrator for the private activation code.":"")
          : "Your request was declined. Contact your ministry administrator with any questions."});
      return tickets;
    });
  }),
  workers: protectedProcedure.query(async({ctx})=>{
    const rights=await rightsFor(ctx.user.openId);
    if(!rights.pastor&&!Object.values(rights.roles).includes("Leader")&&!owner(ctx.user.openId))throw forbidden();
    return workers();
  }),
  retrieve: protectedProcedure.input(z.string().uuid()).mutation(async({ctx,input})=>{
    const rights=await rightsFor(ctx.user.openId);
    const [row]=await (await database()).select().from(ministryAccess).where(eq(ministryAccess.id,input));
    if(!row||row.openId||!row.invitation||!teams.includes(row.scope as Team)||
      !canDelegate(rights,row.scope as Team,row.role as Role))throw forbidden();
    const code=privateCode(row.id,row.email,row.scope,row.role);
    if(hash(code)!==row.invitation)throw new TRPCError({code:"BAD_REQUEST",message:"Older code. Save this assignment again to issue a replacement. The previous code will stop working."});
    return {code,email:row.email,scope:row.scope};
  }),
  bootstrap: protectedProcedure
    .input(setupPlan)
    .mutation(async ({ ctx, input }) => {
      if (!owner(ctx.user.openId)) throw forbidden();
      for(const a of input.assignments) await requireWorker(a.email);
      const tickets = [
        invite(principals[0], input.daniel, "Principal", "principal-daniel"),
        invite(principals[1], input.pway, "Principal", "principal-pway"),
        ...input.assignments.map(a => invite(a.team, a.email, a.role)),
      ];
      // Fixed principal IDs prevent a second bootstrap, including simultaneous requests.
      await (await database())
        .insert(ministryAccess)
        .values(tickets.map(t => t.record));
      return tickets.map(publicTicket);
    }),
  claim: protectedProcedure
    .input(z.string().trim().toLowerCase().regex(/^(?:[0-9a-f]{12}|[0-9a-f]{48})$/,"Enter your full invitation code."))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user.email || !ctx.user.openId.startsWith("ghop:") || !ctx.user.loginMethod?.startsWith("otp:")) throw forbidden();
      const [result] = await (
        await database()
      )
        .update(ministryAccess)
        .set({ openId: ctx.user.openId, invitation: null })
        .where(
          and(
            isNull(ministryAccess.openId), eq(ministryAccess.invitation, hash(input)),
            eq(ministryAccess.email, ctx.user.email.trim().toLowerCase())
          )
        );
      if (result.affectedRows !== 1)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invitation is invalid or belongs to a different email.",
        });
      return true;
    }),
  setupAvailable: protectedProcedure.query(async ({ ctx }) => {
    if (!owner(ctx.user.openId)) return false;
    const rows = await (await database())
      .select({ id: ministryAccess.id })
      .from(ministryAccess)
      .where(eq(ministryAccess.id, "principal-daniel"));
    return !rows.length;
  }),
  roster: protectedProcedure.query(async ({ ctx }) => {
    const rights = await rightsFor(ctx.user.openId);
    const managed = teams.filter(t => rights.roles[t] === "Leader");
    if (!rights.pastor && !managed.length) throw forbidden();
    const rows = await (
      await database()
    )
      .select({
        id: ministryAccess.id,
        team: ministryAccess.scope,
        email: ministryAccess.email,
        role: ministryAccess.role,
        identity: ministryAccess.openId,
      })
      .from(ministryAccess)
      .where(
        rights.pastor ? inArray(ministryAccess.scope, [...teams,...principals]) : inArray(ministryAccess.scope, managed)
      );
    return rows.map(({ identity, ...r }) => ({
      ...r,
      team: r.team === "Pastor Pway" ? principals[1] : r.team,
      active: Boolean(identity),
    }));
  }),
  grant: protectedProcedure
    .input(assignment)
    .mutation(async ({ ctx, input }) => {
      const rights = await rightsFor(ctx.user.openId);
      if (!canDelegate(rights, input.team, input.role)) throw forbidden();
      await requireWorker(input.email);
      return (await database()).transaction(async tx => {
        const [row] = await tx
          .select()
          .from(ministryAccess)
          .where(
            and(
              eq(ministryAccess.scope, input.team),
              eq(ministryAccess.email, input.email)
            )
          )
          .for("update");
        if (!canDelegate(rights, input.team, input.role, row?.role as Role))
          throw forbidden();
        if(row?.openId && row.role===input.role)throw new TRPCError({code:"CONFLICT",message:"This role is already active."});
        const ticket = invite(input.team, input.email, input.role);
        if (row)
          await tx
            .update(ministryAccess)
            .set(ticket.record)
            .where(eq(ministryAccess.id, row.id));
        else await tx.insert(ministryAccess).values(ticket.record);
        return [publicTicket(ticket)];
      });
    }),
  revoke: protectedProcedure
    .input(z.string().uuid())
    .mutation(async ({ ctx, input }) => {
      const rights = await rightsFor(ctx.user.openId);
      return (await database()).transaction(async tx => {
        const [row] = await tx
          .select()
          .from(ministryAccess)
          .where(eq(ministryAccess.id, input))
          .for("update");
        if (
          !row ||
          !teams.includes(row.scope as Team) ||
          !canDelegate(rights, row.scope as Team, row.role as Role)
        )
          throw forbidden();
        await tx.delete(ministryAccess).where(eq(ministryAccess.id, input));
        return true;
      });
    }),
});
