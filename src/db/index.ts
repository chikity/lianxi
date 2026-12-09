import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgres://lianxi:lianxi@localhost:5432/lianxi",
});

export const db = drizzle(pool, { schema });
export { schema };
