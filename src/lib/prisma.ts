import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

const connectionString = process.env.DATABASE_URL!;

const isPooledConnection = connectionString.includes("pgbouncer=true");

const pool = new Pool({
  connectionString,
  max: 20,                     
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000, 
  ...(isPooledConnection && {
    statement_timeout: 10000,  
  }),
});

pool.on("error", (err: Error) => {
  console.error("Unexpected pool error:", err);
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});