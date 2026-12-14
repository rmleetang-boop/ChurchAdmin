import { createHash, createHmac, timingSafeEqual } from "node:crypto";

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

// Scope the session to one reserved identity and invalidate it on key rotation.
export function adminSession(openId: string) {
  const secret = key();
  if (!secret) return undefined;
  const tag = createHmac("sha256", process.env.JWT_SECRET || "")
    .update("ghop-session:" + openId + ":" + secret).digest("hex");
  return "ghop-key:" + tag;
}

const failures = new Map<string, {until:number; count:number}>();
export function checkLogin(ip: string, password: string, now = Date.now()) {
  const window = failures.get(ip);
  if (window && window.until > now && window.count >= 10) return "limited";
  if (matchesKey(password)) {
    failures.delete(ip);
    return "valid";
  }
  if (window && window.until > now) window.count++;
  else {
    if (failures.size >= 4096) {
      for (const [id, item] of failures) if (item.until <= now) failures.delete(id);
      if (failures.size >= 4096) return "limited";
    }
    failures.set(ip, {until:now + 60000, count:1});
  }
  return "invalid";
}
