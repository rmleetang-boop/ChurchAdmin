import { randomBytes } from "node:crypto";
import { upsertUser } from "./db";
import { database } from "./teamAccess";
import { and, eq, isNull } from "drizzle-orm";
import { users, ministryAccess } from "../drizzle/schema";
import { matchesKey, reservedId, mailboxPrefix } from "./adminKey";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure } from "./_core/trpc";
import { emailInput } from "../shared/access";

const password = z.string().min(8, "Use at least 8 characters.").max(1024);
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

// Preserve existing ministry profiles. Only a verified mailbox can bind a reserved row.
export async function identity(email: string, uuid: string, bind = false) {
  const db = await database();
  const id = reservedId(email);
  if (!id) return "ghop:" + uuid;
  const reserved = and(eq(ministryAccess.id,id),eq(ministryAccess.email,email),
    eq(ministryAccess.role,id === "technical-ghop" ? "Technical" : "Principal"));
  const [row] = await db.select().from(ministryAccess).where(reserved);
  if (!row) throw unavailable();
  const openId = row.openId || "ghop:key:" + id;
  if (!openId.startsWith("ghop:")) throw unavailable();
  if (bind && !row.openId) {
    await db.update(ministryAccess).set({openId,invitation:null})
      .where(and(reserved,isNull(ministryAccess.openId)));
    const [linked] = await db.select().from(ministryAccess).where(reserved);
    if (linked?.openId !== openId) throw unavailable();
  }
  return openId;
}

export function confirmed(user: any, email: string) {
  return user?.email_confirmed_at && user.email?.toLowerCase() === email &&
    z.string().uuid().safeParse(user.id).success;
}

export const accountActions = {
  requestCode: publicProcedure.input(z.object({email:emailInput, register:z.boolean()}))
    .mutation(async ({input}) => {
      const response = await authRequest("otp",{email:input.email,create_user:input.register});
      if (!response.ok && (input.register || (await response.json()).error_code !== "otp_disabled"))
        throw new TRPCError({code:"BAD_REQUEST",message:"Could not send a code. Check your address and try again shortly."});
      return true;
    }),
  register: publicProcedure.input(z.object({
    membership:z.enum(["member","worker","reset"]), email:emailInput, password, code:z.string().trim().regex(/^\d{6,10}$/, "Enter the code from your email."),
  })).mutation(async ({input:{email,code,password,membership}}) => {
    if (matchesKey(password)) throw new TRPCError({code:"BAD_REQUEST",message:"Choose a new personal password."});
    if(membership==="reset"){
      const [registered]=await (await database()).select({id:users.id}).from(users).where(eq(users.email,email)).limit(1);
      if(!registered)throw new TRPCError({code:"BAD_REQUEST",message:"Please register first."});
    }
    const verified = await authRequest("verify",{email,token:code,type:"email"});
    const data = verified.ok && await verified.json();
    if (!data?.access_token || !confirmed(data.user,email))
      throw new TRPCError({code:"BAD_REQUEST",message:"That code is invalid or expired. Check the latest email or request another code."});
    const updated = await authRequest("user",{password},data.access_token);
    const user = await updated.json();
    if (!updated.ok || !confirmed(user,email) || user.id !== data.user.id)
      throw new TRPCError({code:"BAD_REQUEST",message:"Request a fresh code and choose a stronger password different from the previous one."});
    const openId = await identity(email,user.id,true);
    const loginMethod = mailboxPrefix(email,user.id) + randomBytes(12).toString("hex");
    await upsertUser({openId,email,loginMethod,membership:membership==="reset"?"member":membership});
    return true;
  }),
};
