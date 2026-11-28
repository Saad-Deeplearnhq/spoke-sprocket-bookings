import { databasePath, openDatabase } from './database.js';
import { seedIfEmpty } from './sample-bookings.js';

const database = openDatabase(databasePath);
try {
  const count = seedIfEmpty(database);
  console.log(count ? `Added ${count} sample bookings.` : 'Database already has bookings; no samples added.');
} finally {
  database.close();
}
