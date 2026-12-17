import postgres from "postgres";

export type SqlClient = postgres.Sql;

export function createDbClient(databaseUrl: string): SqlClient {
  return postgres(databaseUrl, {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
  });
}
