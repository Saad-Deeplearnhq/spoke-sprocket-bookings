// What this does: prints a short summary of the bookings in the database for the weekly staff meeting.
import { openDatabase, databasePath } from '../../../database.js';

const database = openDatabase(databasePath);
const rows = database.prepare('SELECT branch, status, COUNT(*) AS count FROM bookings GROUP BY branch, status').all();

const summary = {};
for (const { branch, status, count } of rows) {
  summary[branch] ??= { booked: 0, 'in progress': 0, ready: 0, collected: 0 };
  summary[branch][status] = count;
}

console.log('Weekly bookings summary');
for (const [branch, counts] of Object.entries(summary)) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(`${branch}: ${total} bookings (${counts.booked} booked, ${counts['in progress']} in progress, ${counts.ready} ready, ${counts.collected} collected)`);
}