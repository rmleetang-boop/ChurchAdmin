import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { sdk } from "./_core/sdk";
import { getSessionCookieOptions } from "./_core/cookies";
import { publicProcedure } from "./_core/trpc";
import { getUserByOpenId, upsertUser } from "./db";
import { authRequest } from "./accountActions";
import { and,eq } from "drizzle-orm";
import { ministryAccess } from "../drizzle/schema";
import { createHash } from "node:crypto";
import { database } from "./teamAccess";

const unavailable = () => new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Sign-in is unavailable. Please contact your ministry administrator." });
export const passwordLogin = publicProcedure
  .input(z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(1024) }))
  .mutation(async ({ ctx, input }) => {
    if ((process.env.JWT_SECRET?.length ?? 0) < 32 || !process.env.DATABASE_URL) throw unavailable();
    const email = input.email.toLowerCase();
    const response = await authRequest("token?grant_type=password",{...input,email});
    const user = response.ok ? (await response.json()).user : undefined;
    if (!user?.email_confirmed_at || !z.string().uuid().safeParse(user.id).success || user.email?.toLowerCase() !== input.email.toLowerCase())
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Check your email and password." });
    const openId = (email === "rmleetang@gmail.com" ? "ghop:tech:" : "ghop:") + user.id;
    const name = user.email;
    const maxAge = 8 * 60 * 60 * 1000;
    const db = await database();
    const [bound] = await db.select().from(ministryAccess).where(and(eq(ministryAccess.openId,openId),eq(ministryAccess.email,email),eq(ministryAccess.id,"technical-ghop")));
    const marker = "bound:" + createHash("sha256").update(email).digest("hex").slice(0,48);
    if (email === "rmleetang@gmail.com" && !bound) throw new TRPCError({code:"FORBIDDEN",message:"Complete Administrator setup first. Use the private setup key and choose a new password."});
    const existing = await getUserByOpenId(openId);
    await upsertUser({ openId, email: user.email, name, ...(bound ? {loginMethod: marker} : existing ? {} : {loginMethod: "password"}), lastSignedIn: new Date() });
    const token = await sdk.signSession({ openId, appId: "ghop-admin", name }, { expiresInMs: maxAge });
    ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), sameSite: "lax", maxAge });
    return true;
  });
