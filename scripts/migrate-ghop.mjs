import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for GHOP");

const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
  await connection.query("UPDATE ministry_access SET scope='Apostle Daniel Katching' WHERE scope='Apostle Daniel Kaching' AND role='Principal'");
  // Idempotently reserve access. Only private setup can bind each identity.
  await connection.query(`INSERT INTO ministry_access (id, scope, email, role)
    VALUES ('principal-daniel','Apostle Daniel Katching','danieltkatshing@gmail.com','Principal'),
           ('principal-pway','Pastor Phiwe','ghoppastorphiwe@gmail.com','Principal'),
           ('principal-ministry','Pastor Phiwe','ghopministries5@gmail.com','Principal'),
           ('technical-ghop','Technical administrator','rmleetang@gmail.com','Technical')
    ON DUPLICATE KEY UPDATE id = id`);
  const [rows] = await connection.query(
    "SELECT COUNT(*) AS total FROM departments WHERE branchId = 1 AND active = 1"
  );
  console.log("GHOP schema ready. Active departments:", rows[0].total);
} finally {
  await connection.end();
}
