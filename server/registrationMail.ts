import { eq, lte } from "drizzle-orm";
import { registrationMail } from "../drizzle/schema";
import { adminEmails } from "./adminKey";
import { getDb } from "./db";

type Notice = typeof registrationMail.$inferSelect;

const verse = "“For My house shall be called a house of prayer for all nations.”";
const motto = "Prayer · Worship · Power · Purpose";
const ministry = "God’s House of Prayer Ministries";
const privacy = "Please keep these contact details within GHOP administration.";

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function registrationMessages(row: Notice) {
  const details = [
    ["Full name", row.fullName.replace(/\s+/g," ")],
    ["Cellphone", row.phone],
    ["Verified email", row.email],
  ];
  const text = [
    ministry, "", "A new member has completed registration.",
    ...details.map(([label, value]) => label + ": " + value),
    "", privacy, "", "GHOP Administration", motto, verse, "Isaiah 56:7 (NKJV)",
  ].join("\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>New member registration</title>
<style>@media only screen and (max-width:480px){
.outer{padding:0!important}.content{padding:26px 20px!important}.title{font-size:27px!important;line-height:33px!important}
.brand{font-size:24px!important}.motto{letter-spacing:1px!important;font-size:10px!important}}
</style></head>
<body style="margin:0;background:#f3f1eb;font-family:Arial,sans-serif;color:#152c46">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">A new member has completed their GHOP profile.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f3f1eb"><tr>
<td align="center" class="outer" style="padding:28px 10px">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:600px;table-layout:fixed;border-collapse:collapse">
<tr><td bgcolor="#071e40" align="center" style="border-top:4px solid #d4a746;padding:9px 14px 25px">
<img src="https://ghop-admin.fly.dev/ghop-emblem.png" width="108" height="108" alt="GHOP" style="display:block;border:0;color:#f5ce79;margin:0 auto">
<div class="brand" style="font:normal 29px/1.12 Georgia,serif;color:#ffffff">God’s House of<br>Prayer Ministries</div>
<div style="margin-top:13px;font:bold 10px/16px Arial,sans-serif;letter-spacing:2.4px;color:#f1ce84">MINISTRY ADMINISTRATION</div>
</td></tr>
<tr><td class="content" style="padding:32px 40px">
<h1 class="title" style="margin:0;color:#0a2446;font:normal 32px/39px Georgia,serif">New member registration</h1>
<p style="margin:9px 0 22px;font:16px/24px Arial,sans-serif;color:#435364">A new member has verified their email address and completed their profile.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f8f7f1" style="table-layout:fixed;border-left:3px solid #c99c3f">
${details.map(([label,value],i)=>`<tr><td style="padding:15px 19px;${i ? "border-top:1px solid #e4dfd1;" : ""}">
<div style="font:bold 11px/16px Arial,sans-serif;color:#28564b;letter-spacing:1.4px">${label.toUpperCase()}</div>
<div dir="auto" style="padding-top:3px;font:17px/24px Arial,sans-serif;color:#102a47;word-break:break-word;overflow-wrap:anywhere">${escapeHtml(value)}</div></td></tr>`).join("")}
</table>
<p style="margin:19px 0 0;font:14px/21px Arial,sans-serif;color:#52606e">${privacy}</p>
</td></tr>
<tr><td align="center" style="padding:21px 24px 24px;border-top:1px solid #e6dcc5">
<div style="font:italic 18px/26px Georgia,serif;color:#183f36">${verse}</div>
<div style="margin-top:9px;font:bold 11px/16px Arial,sans-serif;color:#85621d;letter-spacing:1.7px">ISAIAH 56:7 &nbsp;·&nbsp; NKJV</div>
</td></tr>
<tr><td class="motto" align="center" bgcolor="#071e40" style="padding:19px 8px;color:#f1ce84;font:bold 12px/20px Arial,sans-serif;letter-spacing:1.6px">${motto.toUpperCase()}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return adminEmails.map(to => ({
    from: "GHOP Ministry <noreply@ghopministry.online>",
    to: [to],
    subject: "GHOP | New member registration",
    text, html,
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
