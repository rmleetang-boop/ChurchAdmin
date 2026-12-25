import { createHash, timingSafeEqual } from "node:crypto";

const accounts = new Map([
  ["danieltkatshing@gmail.com", "principal-daniel"],
  ["ghoppastorphiwe@gmail.com", "principal-pway"],
  ["ghopministries5@gmail.com", "principal-ministry"],
  ["rmleetang@gmail.com", "technical-ghop"],
]);

export function reservedId(email: string) {
  return accounts.get(email.trim().toLowerCase());
}

function key() {
  const value = process.env.GHOP_SETUP_KEY;
  return value && value.length >= 20 ? value : undefined;
}

const digest = (s: string) => createHash("sha256").update(s).digest();
export function matchesKey(password: string) {
  const secret = key();
  return !!secret && timingSafeEqual(digest(secret), digest(password));
}


export function mailboxPrefix(email: string, uuid: string) {
  return "otp:" + digest(uuid + ":" + email).toString("hex").slice(0,32) + ":";
}

export const adminEmails = Object.freeze(Array.from(accounts.keys()));
