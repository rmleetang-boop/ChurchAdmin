import { adminSession, checkLogin, reservedId, matchesKey } from "./adminKey";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { sdk } from "./_core/sdk";
import { getSessionCookieOptions } from "./_core/cookies";
import { publicProcedure } from "./_core/trpc";
import { getUserByOpenId, upsertUser } from "./db";
import { authRequest } from "./accountActions";
import { and,eq,isNull } from "drizzle-orm";
import { ministryAccess } from "../drizzle/schema";
import { createHash } from "node:crypto";
import { database } from "./teamAccess";

const unavailable = () => new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Sign-in is unavailable. Please contact your ministry administrator." });
export const passwordLogin = publicProcedure
  .input(z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(1024) }))
  .mutation(async ({ ctx, input }) => {
    if ((process.env.JWT_SECRET?.length ?? 0) < 32 || !process.env.DATABASE_URL) throw unavailable();
    const email = input.email.toLowerCase();
    const invalid = () => new TRPCError({ code:"UNAUTHORIZED", message:"Check your email and password." });
    const id = reservedId(email);
    let openId: string;
    let appId = "ghop-admin";
    let loginMethod: string | undefined;
    if (id) {
      const status = checkLogin(ctx.req.get("fly-client-ip") || ctx.req.ip || "local", input.password);
      if (status === "limited") throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Please wait one minute before trying again."});
      if (status !== "valid") throw invalid();
      const db = await database();
      const reserved = and(eq(ministryAccess.id,id),eq(ministryAccess.email,email),
        eq(ministryAccess.role,id === "technical-ghop" ? "Technical" : "Principal"));
      const [row] = await db.select().from(ministryAccess).where(reserved);
      if (!row) throw unavailable();
      openId = row.openId || "ghop:key:" + id;
      if (!row.openId) {
        await db.update(ministryAccess).set({openId,invitation:null})
          .where(and(reserved,isNull(ministryAccess.openId)));
        const [linked] = await db.select().from(ministryAccess).where(reserved);
        if (linked?.openId !== openId) throw unavailable();
      }
      const tag = adminSession(openId);
      if (!tag) throw unavailable();
      appId = tag;
      loginMethod = "bound:" + createHash("sha256").update(email).digest("hex").slice(0,48);
    } else {
      if (matchesKey(input.password)) throw invalid();
      const response = await authRequest("token?grant_type=password",{...input,email});
      const user = response.ok ? (await response.json()).user : undefined;
      if (!user?.email_confirmed_at || !z.string().uuid().safeParse(user.id).success || user.email?.toLowerCase() !== email)
        throw invalid();
      openId = "ghop:" + user.id;
      await database();
      if (!await getUserByOpenId(openId)) loginMethod = "password";
    }
    const maxAge = 8 * 60 * 60 * 1000;
    await upsertUser({openId,email,name:email,...(loginMethod ? {loginMethod} : {}),lastSignedIn:new Date()});
    const token = await sdk.signSession({openId,appId,name:email},{expiresInMs:maxAge});
    ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), sameSite: "lax", maxAge });
    return true;
  });
