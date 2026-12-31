import { randomUUID } from "node:crypto";
import { departmentRequests as requests, ministryAccess, roster } from "../drizzle/schema";
import { TRPCError } from "@trpc/server";
import { registrationMail } from "../drizzle/schema";
import { flushRegistrationMail } from "./registrationMail";
import { and, eq } from "drizzle-orm";
import { emailInput } from "../shared/access";
import { memberProfiles, users } from "../drizzle/schema";
import { profileInput } from "../shared/profile";
import { protectedProcedure, router } from "./_core/trpc";
import { database, forbidden, rightsFor } from "./teamAccess";

export const profilesRouter = router({
  findByEmail: protectedProcedure
    .input(emailInput)
    .query(async ({ ctx, input }) => {
      if (!(await rightsFor(ctx.user.openId)).pastor) throw forbidden();
      const [record] = await (await database())
        .select({ profile: memberProfiles, email: users.email })
        .from(users)
        .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
        .where(eq(users.email, input))
        .limit(1);
      return record ?? null;
    }),
  mine: protectedProcedure.query(async ({ ctx }) => {
    const [profile] = await (await database())
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, ctx.user.id))
      .limit(1);
    return profile ?? null;
  }),
  save: protectedProcedure
    .input(profileInput)
    .mutation(async ({ ctx, input: {departments = [], ...input} }) => {
      const userId = ctx.user.id;
      const created = await (await database()).transaction(async tx => {
        // Serialize concurrent submissions for this account, including its first save.
        const [account] = await tx.select().from(users)
          .where(eq(users.id,userId)).for("update");
        if (!account?.email) throw forbidden();
        const [existing] = await tx.select({id:memberProfiles.userId}).from(memberProfiles)
          .where(eq(memberProfiles.userId,userId)).for("update");
        for (const team of new Set(departments)) {
          if (!account.openId.startsWith("ghop:") || !account.loginMethod?.startsWith("otp:")) throw forbidden();
          const [current] = await tx.select().from(requests)
            .where(and(eq(requests.memberId,userId),eq(requests.team,team))).for("update");
          if (current?.status === "pending") continue;
          const [assigned] = await tx.select().from(ministryAccess)
            .where(and(eq(ministryAccess.email,account.email),eq(ministryAccess.scope,team)));
          const [listed] = await tx.select().from(roster)
            .where(and(eq(roster.memberId,userId),eq(roster.team,team),eq(roster.active,1)));
          if (assigned || listed) continue;
          const id = randomUUID();
          if (current) await tx.update(requests).set({id,status:"pending",requestedAt:new Date(),
            reviewedBy:null,reviewedAt:null,assignedRole:null}).where(eq(requests.id,current.id));
          else await tx.insert(requests).values({id,memberId:userId,team});
        }
        if (existing) {
          await tx.update(memberProfiles).set(input).where(eq(memberProfiles.userId,userId));
          return false;
        }
        if (!input.phone) throw new TRPCError({code:"BAD_REQUEST",message:"Enter your cellphone number."});
        await tx.insert(memberProfiles).values({userId,...input});
        await tx.insert(registrationMail).values({
          userId, fullName:input.fullName, phone:input.phone, email:account.email,
        });
        return true;
      });
      if (created) void flushRegistrationMail();
      return true;
    }),
});
