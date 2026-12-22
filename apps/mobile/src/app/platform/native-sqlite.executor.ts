import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import { SQLITE_SCHEMA, SqlExecutor, type SqlStatement } from '@cave/data-access';

const DATABASE = 'cave_des_vins';
const VERSION = 1;
const PASSPHRASE_KEY = 'database-passphrase';

/** Encrypted database whose random passphrase is kept in the Keychain or Keystore. */
export class NativeSqliteExecutor extends SqlExecutor {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private connection?: Promise<SQLiteDBConnection>;

  async query(statement: string, values: readonly string[]): Promise<readonly { data: string }[]> {
    const result = await (await this.open()).query(statement, [...values]);
    return (result.values ?? []) as { data: string }[];
  }

  async transaction(statements: readonly SqlStatement[]): Promise<void> {
    const set = statements.map(({ statement, values }) => ({ statement, values: [...values] }));
    await (await this.open()).executeSet(set, true);
  }

  private open(): Promise<SQLiteDBConnection> {
    return (this.connection ??= this.connect().catch((error: unknown) => {
      // Lets the next access try again instead of failing for the whole session.
      this.connection = undefined;
      throw error;
    }));
  }

  private async connect(): Promise<SQLiteDBConnection> {
    if (!(await this.sqlite.isSecretStored()).result) {
      await this.sqlite.setEncryptionSecret(await passphrase());
    }
    const consistent = (await this.sqlite.checkConnectionsConsistency()).result;
    const exists = (await this.sqlite.isConnection(DATABASE, false)).result;
    const connection =
      consistent && exists
        ? await this.sqlite.retrieveConnection(DATABASE, false)
        : await this.sqlite.createConnection(DATABASE, true, 'secret', VERSION, false);
    await connection.open();
    await connection.execute(SQLITE_SCHEMA.map(({ statement }) => `${statement};`).join('\n'));
    return connection;
  }
}

async function passphrase(): Promise<string> {
  const stored = await SecureStorage.getItem(PASSPHRASE_KEY);
  if (stored) {
    return stored;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const value = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStorage.setItem(PASSPHRASE_KEY, value);
  return value;
}
