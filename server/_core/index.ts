import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { getDb } from "../db";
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
  // Some deployments start the container directly without a migration job.
  // Apply only the additive request table on those instances.
  if (process.env.NODE_ENV === "production" && process.env.DATABASE_URL) {
    try {
      const db = await getDb();
      if (db) {
        const [tables] = await db.execute(sql`SELECT 1 FROM information_schema.tables
          WHERE table_schema = DATABASE() AND table_name = 'ghop_department_requests'`);
        if (Array.isArray(tables) && !tables.length)
          await db.execute(sql.raw(await readFile("drizzle/0017_department_requests.sql","utf8")));
      }
    } catch {
      console.error("Department requests require migration 0017. Check the database migration account.");
    }
  }
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok" });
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
