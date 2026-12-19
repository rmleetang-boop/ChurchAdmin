import { eq, lte } from "drizzle-orm";
import { registrationMail } from "../drizzle/schema";
import { adminEmails } from "./adminKey";
import { getDb } from "./db";

type Notice = typeof registrationMail.$inferSelect;

export function registrationMessages(row: Notice) {
  const text = [
    "A new member has completed registration at God’s House of Prayer Ministry.",
    "",
    "Full name: " + row.fullName.replace(/\s+/g," "),
    "Cellphone: " + row.phone,
    "Email: " + row.email,
    "",
    "Please keep these contact details within GHOP administration.",
  ].join("\n");
  return adminEmails.map(to => ({
    from: "GHOP Ministry <noreply@ghopministry.online>",
    to: [to],
    subject: "GHOP | New member registration",
    text,
  }));
}

let running = false;
export async function flushRegistrationMail() {
  if (running || process.env.NODE_ENV !== "production") return;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("Registration emails pending configuration");
    return;
  }
  running = true;
  try {
    const db = await getDb();
    if (!db) return;
    for (let i = 0; i < 20; i++) {
      // Lease the job before sending so other machines can safely process the queue.
      const row = await db.transaction(async tx => {
        const now = Math.floor(Date.now()/1000);
        const [job] = await tx.select().from(registrationMail)
          .where(lte(registrationMail.nextAttempt,now))
          .orderBy(registrationMail.nextAttempt).limit(1).for("update");
        if (!job) return;
        await tx.update(registrationMail).set({nextAttempt:now+120})
          .where(eq(registrationMail.userId,job.userId));
        return job;
      });
      if (!row) break;
      const response = await fetch("https://api.resend.com/emails/batch", {
        method:"POST", redirect:"error", signal:AbortSignal.timeout(12000),
        headers:{
          "Authorization":"Bearer " + key,
          "Content-Type":"application/json",
          "Idempotency-Key":"ghop-registration-" + row.userId,
        },
        body:JSON.stringify(registrationMessages(row)),
      });
      if (!response.ok || (await response.json()).data?.length !== adminEmails.length) {
        console.warn("Registration mail queued for retry",response.status);
        break;
      }
      await db.delete(registrationMail).where(eq(registrationMail.userId,row.userId));
    }
  } catch {
    console.warn("Registration email delivery interrupted, will retry");
  } finally {
    running = false;
  }
}
