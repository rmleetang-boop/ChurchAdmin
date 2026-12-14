import { matchesKey, reservedId } from "./adminKey";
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

export const accountActions = {
  register: publicProcedure.input(z.object({email: emailInput, password})).mutation(async ({input}) => {
    if (reservedId(input.email) || matchesKey(input.password))
      throw new TRPCError({code:"BAD_REQUEST", message:"These details cannot be registered. Use Sign in if you have an account."});
    const response = await authRequest("signup", input);
    const data = await response.json();
    if (!response.ok || !data.access_token || !data.user?.id)
      throw new TRPCError({code:"BAD_REQUEST",message:data.code === "weak_password" ? "Choose a stronger password." : "Account could not be created. If already registered, sign in."});
    return true;
  }),
};
