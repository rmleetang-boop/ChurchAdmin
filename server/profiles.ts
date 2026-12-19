import { TRPCError } from "@trpc/server";
import { registrationMail } from "../drizzle/schema";
import { flushRegistrationMail } from "./registrationMail";
import { eq } from "drizzle-orm";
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
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      const created = await (await database()).transaction(async tx => {
        // Serialize concurrent submissions for this account, including its first save.
        const [account] = await tx.select({email:users.email}).from(users)
          .where(eq(users.id,userId)).for("update");
        if (!account?.email) throw forbidden();
        const [existing] = await tx.select({id:memberProfiles.userId}).from(memberProfiles)
          .where(eq(memberProfiles.userId,userId)).for("update");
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
