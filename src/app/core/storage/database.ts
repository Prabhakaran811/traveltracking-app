import { Injectable } from "@angular/core";
import { Capacitor } from "@capacitor/core";
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from "@capacitor-community/sqlite";
import type { Snapshot } from "../models/trip";
import type { FuelDraft } from "../models/fuel";

const empty = (): Snapshot => ({ customers: [], trips: [] });

@Injectable({ providedIn: "root" })
export class TripDatabase {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private connection?: Promise<SQLiteDBConnection>;
  private writes: Promise<unknown> = Promise.resolve();

  private open() {
    this.connection ??= this.connect().catch((error) => {
      this.connection = undefined;
      throw error;
    });
    return this.connection;
  }

  private async connect() {
    if (Capacitor.getPlatform() !== "android")
      throw new Error("Persistent trip storage requires the Android app.");
    const exists = await this.sqlite.isConnection("vt_driver", false);
    const db = exists.result
      ? await this.sqlite.retrieveConnection("vt_driver", false)
      : await this.sqlite.createConnection(
          "vt_driver",
          false,
          "no-encryption",
          1,
          false,
        );
    if (!(await db.isDBOpen()).result) await db.open();
    await db.execute(
      "CREATE TABLE IF NOT EXISTS driver_trip_state (owner TEXT PRIMARY KEY NOT NULL, snapshot TEXT NOT NULL)",
    );
    await db.execute(
      "CREATE TABLE IF NOT EXISTS driver_fuel_outbox (owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (owner,id))",
    );
    return db;
  }

  async read(owner: string) {
    const db = await this.open();
    return this.readSnapshot(db, owner);
  }

  async readFuel(owner: string): Promise<FuelDraft[]> {
    const rows = await (
      await this.open()
    ).query(
      "SELECT payload FROM driver_fuel_outbox WHERE owner = ? ORDER BY rowid",
      [owner],
    );
    return (rows.values ?? []).map(
      (row: { payload: string }) => JSON.parse(row.payload) as FuelDraft,
    );
  }

  async saveFuel(owner: string, draft: FuelDraft) {
    await (
      await this.open()
    ).run(
      "INSERT INTO driver_fuel_outbox(owner,id,payload) VALUES (?,?,?) ON CONFLICT(owner,id) DO UPDATE SET payload=excluded.payload",
      [owner, draft.id, JSON.stringify(draft)],
    );
  }

  async deleteFuel(owner: string, id: string) {
    await (
      await this.open()
    ).run("DELETE FROM driver_fuel_outbox WHERE owner = ? AND id = ?", [
      owner,
      id,
    ]);
  }

  private async readSnapshot(
    db: SQLiteDBConnection,
    owner: string,
  ): Promise<Snapshot> {
    const record = (
      await db.query("SELECT snapshot FROM driver_trip_state WHERE owner = ?", [
        owner,
      ])
    ).values?.[0];
    return typeof record?.snapshot === "string"
      ? (JSON.parse(record.snapshot) as Snapshot)
      : empty();
  }

  save(owner: string, edit: (data: Snapshot) => Snapshot) {
    const operation = this.writes.then(async () => {
      const db = await this.open();
      const snapshot = edit(await this.readSnapshot(db, owner));
      await db.run(
        "INSERT INTO driver_trip_state(owner,snapshot) VALUES (?,?) ON CONFLICT(owner) DO UPDATE SET snapshot=excluded.snapshot",
        [owner, JSON.stringify(snapshot)],
      );
      return snapshot;
    });
    this.writes = operation.catch(() => undefined);
    return operation;
  }
}
