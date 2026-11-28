import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export const databasePath = fileURLToPath(new URL('./bookings.sqlite', import.meta.url));

export function openDatabase(path) {
  const database = new DatabaseSync(path);
  database.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      bike TEXT NOT NULL,
      service TEXT NOT NULL,
      branch TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'booked'
    )
  `);
  return database;
}
