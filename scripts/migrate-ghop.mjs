import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for GHOP");

const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
  const [rows] = await connection.query(
    "SELECT COUNT(*) AS total FROM departments WHERE branchId = 1 AND active = 1"
  );
  console.log("GHOP schema ready. Active departments:", rows[0].total);
} finally {
  await connection.end();
}
