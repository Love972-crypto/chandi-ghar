import {
  createClient,
  type Client,
  type InStatement,
  type InValue,
  type ResultSet,
  type Row as LibSqlRow,
} from "@libsql/client";

export type DatabaseMeta = {
  changes: number;
  last_row_id?: number;
};

export type DatabaseResult<Row extends Record<string, unknown> = Record<string, unknown>> = {
  success: true;
  results: Row[];
  meta: DatabaseMeta;
};

export interface DatabasePreparedStatement {
  bind(...values: unknown[]): DatabasePreparedStatement;
  first<Row extends Record<string, unknown> = Record<string, unknown>>(): Promise<Row | null>;
  all<Row extends Record<string, unknown> = Record<string, unknown>>(): Promise<DatabaseResult<Row>>;
  run<Row extends Record<string, unknown> = Record<string, unknown>>(): Promise<DatabaseResult<Row>>;
}

export interface Database {
  prepare(sql: string): DatabasePreparedStatement;
  batch(statements: DatabasePreparedStatement[]): Promise<DatabaseResult[]>;
}

function normalizeArguments(values: unknown[]): InValue[] {
  return values.map((value) => {
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "bigint" ||
      typeof value === "boolean" ||
      value instanceof ArrayBuffer
    ) {
      return value;
    }
    if (value instanceof Uint8Array) {
      const copy = new Uint8Array(value.byteLength);
      copy.set(value);
      return copy.buffer;
    }
    if (value === undefined) return null;
    throw new TypeError(`Unsupported database parameter type: ${typeof value}`);
  });
}

function toNumber(value: bigint | undefined) {
  if (value === undefined) return undefined;
  const converted = Number(value);
  if (!Number.isSafeInteger(converted)) {
    throw new RangeError("Database row id exceeded JavaScript's safe integer range.");
  }
  return converted;
}

function normalizeResult<Row extends Record<string, unknown>>(result: ResultSet): DatabaseResult<Row> {
  return {
    success: true,
    results: result.rows.map((row: LibSqlRow) => ({ ...row }) as unknown as Row),
    meta: {
      changes: result.rowsAffected,
      last_row_id: toNumber(result.lastInsertRowid),
    },
  };
}

class LibSqlPreparedStatement implements DatabasePreparedStatement {
  constructor(
    private readonly client: Client,
    private readonly sql: string,
    private readonly args: InValue[] = [],
  ) {}

  bind(...values: unknown[]) {
    return new LibSqlPreparedStatement(this.client, this.sql, normalizeArguments(values));
  }

  statement(): InStatement {
    return { sql: this.sql, args: this.args };
  }

  async first<Row extends Record<string, unknown> = Record<string, unknown>>() {
    const result = await this.client.execute(this.statement());
    const row = result.rows[0];
    return row ? ({ ...row } as unknown as Row) : null;
  }

  async all<Row extends Record<string, unknown> = Record<string, unknown>>() {
    return normalizeResult<Row>(await this.client.execute(this.statement()));
  }

  async run<Row extends Record<string, unknown> = Record<string, unknown>>() {
    return normalizeResult<Row>(await this.client.execute(this.statement()));
  }
}

class LibSqlDatabase implements Database {
  constructor(private readonly client: Client) {}

  prepare(sql: string) {
    return new LibSqlPreparedStatement(this.client, sql);
  }

  async batch(statements: DatabasePreparedStatement[]) {
    if (!statements.length) return [];
    const batch = statements.map((statement) => {
      if (!(statement instanceof LibSqlPreparedStatement)) {
        throw new TypeError("The database batch contains a statement from another adapter.");
      }
      return statement.statement();
    });
    return (await this.client.batch(batch, "write")).map((result: ResultSet) => normalizeResult(result));
  }
}

let databasePromise: Promise<Database> | null = null;

function isVercelRuntime() {
  return process.env.VERCEL === "1";
}

async function createDatabase(): Promise<Database> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken =
    process.env.TURSO_AUTH_TOKEN?.trim() ||
    process.env.TURSO_DATABASE_TURSO_AUTH_TOKEN?.trim();

  if (isVercelRuntime()) {
    if (!url || !authToken || url.startsWith("file:")) {
      throw new Error(
        "Turso is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN to a remote database in Vercel.",
      );
    }
  }

  if (url && !url.startsWith("file:") && !authToken) {
    throw new Error("TURSO_AUTH_TOKEN is required when TURSO_DATABASE_URL points to a remote database.");
  }

  const databaseUrl = url || "file:.data/chandi-ghar.db";
  if (databaseUrl.startsWith("file:")) {
    const { mkdir } = await import("node:fs/promises");
    await mkdir(".data", { recursive: true });
  }

  const client = createClient({
    url: databaseUrl,
    authToken: authToken || undefined,
    intMode: "number",
  });
  return new LibSqlDatabase(client);
}

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = createDatabase().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

export const getDb = getDatabase;
