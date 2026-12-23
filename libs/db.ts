import {Pool} from "pg";
import {drizzle} from "drizzle-orm/node-postgres";
import * as schema from "./schema";

const globalForPg = globalThis as unknown as {pool?: Pool};

export const pool = globalForPg.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });

if (process.env.NODE_ENV !== "production") globalForPg.pool = pool;

export const db = drizzle({ client: pool, schema });