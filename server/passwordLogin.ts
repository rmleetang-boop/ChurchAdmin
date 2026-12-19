import { mailboxPrefix, matchesKey } from "./adminKey";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { sdk } from "./_core/sdk";
import { getSessionCookieOptions } from "./_core/cookies";
import { publicProcedure } from "./_core/trpc";
import { getUserByOpenId } from "./db";
import { users } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { database } from "./teamAccess";
import { authRequest, confirmed, identity } from "./accountActions";

const unavailable = () => new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Sign-in is unavailable. Please contact your ministry administrator." });
export const passwordLogin = publicProcedure
  .input(z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(1024) }))
  .mutation(async ({ ctx, input }) => {
    if ((process.env.JWT_SECRET?.length ?? 0) < 32 || !process.env.DATABASE_URL) throw unavailable();
    const email = input.email.toLowerCase();
    const invalid = () => new TRPCError({ code:"UNAUTHORIZED", message:"Check your email and password." });
    if (matchesKey(input.password)) throw invalid();
    const before = await (await database()).select({openId:users.openId, method:users.loginMethod})
      .from(users).where(eq(users.email,email));
    const response = await authRequest("token?grant_type=password",{...input,email});
    const user = response.ok ? (await response.json()).user : undefined;
    if (!confirmed(user,email)) throw invalid();
    const openId = await identity(email,user.id);
    const profile = await getUserByOpenId(openId);
    const method = profile?.loginMethod;
    if (profile?.email !== email || !method?.startsWith(mailboxPrefix(email,user.id)))
      throw new TRPCError({code:"UNAUTHORIZED",message:"Choose Register once to confirm your email and set a new personal password."});
    if (!before.some(row => row.openId === openId && row.method === method)) throw invalid();
    const appId = "ghop-mail:" + method;
    const maxAge = 8 * 60 * 60 * 1000;
    const token = await sdk.signSession({openId,appId,name:email},{expiresInMs:maxAge});
    ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), sameSite: "lax", maxAge });
    return true;
  });
