import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { ministryAccess } from "../drizzle/schema";
import { protectedProcedure, publicProcedure } from "./_core/trpc";
import { designation } from "./designatedAccounts";
import { database, forbidden } from "./teamAccess";
import { emailInput } from "../shared/access";

const pastors = [
  { email: "danieltkatshing@gmail.com", name: "Pastor Daniel" },
  { email: "ghopministries5@gmail.com", name: "Pastor Phiwe" },
  { email: "ghoppastorphiwe@gmail.com", name: "Pastor Phiwe" },
];
const tech = "rmleetang@gmail.com";
const password = z.string().min(8, "Use at least 8 characters.").max(1024);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const unavailable = () => new TRPCError({code:"SERVICE_UNAVAILABLE", message:"The account service is temporarily unavailable. Try again shortly."});

export async function authRequest(path: string, body: unknown, token?: string) {
  const host = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!host?.startsWith("https://") || !key) throw unavailable();
  const result = await fetch(new URL("/auth/v1/" + path, host), {
    method: token ? "PUT" : "POST", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { apikey: key, "Content-Type": "application/json", ...(token ? {Authorization: "Bearer " + token} : {}) },
    body: JSON.stringify(body),
  }).catch(() => { throw unavailable(); });
  if (result.status === 429) throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Please wait before trying again."});
  if (result.status >= 500 || result.status === 401) throw unavailable();
  return result;
}

function requireTech(user: Parameters<typeof designation>[0]) {
  if (designation(user) !== "Technical administrator") throw forbidden();
}

export const accountActions = {
  register: publicProcedure.input(z.object({email: emailInput, password})).mutation(async ({input}) => {
    if (input.email === tech || pastors.some(p => p.email === input.email))
      throw new TRPCError({code:"BAD_REQUEST", message:"Reserved account. Use Administrator setup or sign in."});
    const response = await authRequest("signup", input);
    const data = await response.json();
    if (!response.ok || !data.access_token || !data.user?.id)
      throw new TRPCError({code:"BAD_REQUEST",message:data.code === "weak_password" ? "Choose a stronger password." : "Account could not be created. If already registered, sign in."});
    return true;
  }),
  executiveAccounts: protectedProcedure.query(async ({ctx}) => {
    requireTech(ctx.user);
    const rows = await (await database()).select().from(ministryAccess).where(eq(ministryAccess.role,"Principal"));
    return pastors.map(p => ({...p, active:rows.some(r=>r.email===p.email && !!r.openId)}));
  }),
  issueSetup: protectedProcedure.input(emailInput).mutation(async ({ctx,input}) => {
    requireTech(ctx.user);
    const p = pastors.find(p=>p.email===input);
    if (!p) throw forbidden();
    const code = randomBytes(18).toString("base64url");
    // Domain separation prevents redemption through teamAccess.claim.
    const [result] = await (await database()).update(ministryAccess)
      .set({invitation:hash("setup:"+code)})
      .where(and(eq(ministryAccess.email,input),eq(ministryAccess.scope,p.name),eq(ministryAccess.role,"Principal"),isNull(ministryAccess.openId)));
    if (result.affectedRows !== 1) throw forbidden();
    return code;
  }),
  activateAdmin: publicProcedure.input(z.object({email:emailInput, password:password.min(12), code:z.string().trim().min(1).max(256), current:z.string().max(1024).optional()}))
    .mutation(async ({input}) => {
      const {email, password, code, current} = input;
      const db = await database();
      const p = pastors.find(p=>p.email===email);
      if (email === tech) {
        const key = process.env.GHOP_SETUP_KEY;
        if (!key || key.length < 20 || !timingSafeEqual(Buffer.from(hash(key)),Buffer.from(hash(code))) || !current || current===password)
          throw new TRPCError({code:"BAD_REQUEST",message:"Check the setup key and current password. Choose a different new password."});
      } else if (!p) throw forbidden();
      const scope = p?.name ?? "Technical administrator";
      const pending = and(eq(ministryAccess.email,email),eq(ministryAccess.scope,scope),isNull(ministryAccess.openId),
        p ? eq(ministryAccess.invitation,hash("setup:"+code)) : eq(ministryAccess.role,"Technical"));
      const [row] = await db.select().from(ministryAccess).where(pending);
      if (!row) throw new TRPCError({code:"BAD_REQUEST",message:"Setup code is invalid or already used. If activated, sign in."});
      const response = await authRequest(p ? "signup" : "token?grant_type=password",{email,password:p ? password : current});
      const data = await response.json();
      if (!response.ok || !data.access_token || !z.string().uuid().safeParse(data.user?.id).success || data.user.email?.toLowerCase()!==email)
        throw new TRPCError({code:"BAD_REQUEST",message:"Setup failed. Check your details or contact the technical administrator."});
      if (!p) {
        if (data.user.id !== "38328182-adfd-4c3c-880b-e87b85aa2eaf") throw forbidden();
        const changed = await authRequest("user",{password},data.access_token);
        if (!changed.ok) throw new TRPCError({code:"BAD_REQUEST",message:"Choose a different password and try again."});
      }
      const [saved] = await db.update(ministryAccess).set({openId:(p ? "ghop:" : "ghop:tech:")+data.user.id,invitation:null}).where(pending);
      if (saved.affectedRows!==1) throw forbidden();
      return true;
    }),
};
