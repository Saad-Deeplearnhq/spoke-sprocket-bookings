import { createApp } from './app.js';
import { databasePath, openDatabase } from './database.js';
import { seedIfEmpty } from './sample-bookings.js';

const database = openDatabase(databasePath);
const sampleCount = seedIfEmpty(database);
if (sampleCount) console.log(`Added ${sampleCount} sample bookings.`);
const app = createApp(database);

app.listen(3000, () => {
  console.log('Spoke & Sprocket is running at http://localhost:3000');
});
