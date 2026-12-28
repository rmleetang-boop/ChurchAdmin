import { getDb } from "../db";
import { sql } from "drizzle-orm";
import { flushDuties } from "../dutyMail";
import "dotenv/config";
import { flushRegistrationMail } from "../registrationMail";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic } from "./vite";

async function startServer() {
  const port = Number(process.env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be configured as an integer between 1 and 65535");
  }
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });
  // Keep liveness independent. Cache the dependency probe and share concurrent requests.
  let probe: Promise<boolean> | undefined;
  let expires = 0;
  async function ready() {
    const db = await getDb();
    if (!db || !process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY) return false;
    const [[rows], response] = await Promise.all([
      db.execute(sql`SELECT u.membership FROM users u INNER JOIN member_profiles p ON p.user_id = u.id LIMIT 1`),
      fetch(new URL("/auth/v1/settings", process.env.SUPABASE_URL), {
        headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY },
        signal: AbortSignal.timeout(8000), redirect: "error"
      })
    ]);
    return Array.isArray(rows) && rows.length > 0 && response.ok && (await response.json()).external?.email === true;
  }
  app.get("/readyz", async (_req, res) => {
    if (!probe || Date.now() >= expires) {
      expires = Date.now() + 30000;
      probe = ready().catch(() => false);
    }
    const ok = await probe;
    res.set("Cache-Control", "no-store").status(ok ? 200 : 503).json({ status: ok ? "ok" : "unavailable" });
  });
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    const { setupVite } = await import("./viteDev");
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  server.listen(port, "0.0.0.0", () => {
    if (process.env.NODE_ENV === "production") {
      void flushRegistrationMail();
      void flushDuties();
      setInterval(flushDuties, 60000).unref();
      setInterval(flushRegistrationMail, 60000).unref();
    }
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
