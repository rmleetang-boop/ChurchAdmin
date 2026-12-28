import { createServer } from "node:http";
import { access } from "node:fs/promises";

const mode = process.env.GHOP_MODE ?? "preview";
const port = Number(process.env.PORT || 8080);
await access("dist/public/index.html");
await access("dist/index.js");

if (mode === "live") {
  for (const key of ["DATABASE_URL", "JWT_SECRET", "RESEND_API_KEY", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]) {
    if (!process.env[key]?.trim()) throw new Error("Missing " + key);
  }
  if (process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET too short");
  if (new URL(process.env.SUPABASE_URL).protocol !== "https:") throw new Error("HTTPS required");
  await import("../dist/index.js");
} else if (mode === "preview") {
  // Never import the app in preview. Production startup drains the email queues.
  createServer((req, res) => {
    res.writeHead(req.url === "/healthz" ? 200 : 503, {
      "Content-Type": "application/json", "Cache-Control": "no-store"
    });
    res.end('{"mode":"preview"}');
  }).listen(port, "0.0.0.0");
} else if (mode === "check-db") {
  // One-off private job. No schema updates, row contents or connection details in logs.
  const mysql = (await import("mysql2/promise")).default;
  let db;
  try {
    if (!process.env.DATABASE_URL) throw new Error();
    db = await mysql.createConnection(process.env.DATABASE_URL);
    await db.query("START TRANSACTION READ ONLY");
    for (const table of ["users","churches","church_branches","user_branch_access","departments","department_feature_requests","church_members","church_projects","project_contributions","attendance_declarations","communication_campaigns","member_notifications","prayer_requests","prayer_replies","testimonies","sermons","ministry_reports","ministry_access","member_profiles","report_shares","registration_mail","member_highlights","ghop_roster","ghop_roll","ghop_duties"]) {
      const [[row]] = await db.query("SELECT COUNT(*) AS total FROM ??", [table]);
      console.log(table, row.total);
    }
    await db.query("ROLLBACK");
  } catch {
    console.error("GHOP database check failed");
    process.exitCode = 1;
  } finally {
    await db?.end();
  }
} else {
  throw new Error("Unsupported GHOP_MODE");
}
