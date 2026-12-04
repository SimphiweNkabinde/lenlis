import postgres from "postgres";

const globalForSql = globalThis as unknown as { __sql?: postgres.Sql };

// `prepare: false` keeps this compatible with Supabase's transaction pooler (port 6543).
export const sql: postgres.Sql =
  globalForSql.__sql ??
  postgres(process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres", {
    prepare: false,
    max: 10,
  });

if (process.env.NODE_ENV !== "production") globalForSql.__sql = sql;
