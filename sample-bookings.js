import { branches, services, statuses } from './choices.js';

const names = [
  'Alex Park', 'Casey Green', 'Jordan Hill', 'Taylor Reed', 'Morgan Lee',
  'Riley Stone', 'Jamie Bell', 'Avery Brown', 'Sam Carter', 'Robin Woods',
  'Cameron Lane', 'Drew Brooks', 'Quinn Hart', 'Skyler West', 'Parker Gray',
  'Reese Ford', 'Kendall Shaw', 'Charlie Blair', 'Emery Fox', 'Rowan Dale',
];
const bikes = ['Blue road bike', 'Red mountain bike', 'Green city bike', 'Black folding bike'];

export function seedIfEmpty(database) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const { count } = database.prepare('SELECT COUNT(*) AS count FROM bookings').get();
    if (count > 0) {
      database.exec('COMMIT');
      return 0;
    }

    const insert = database.prepare(`
      INSERT INTO bookings (name, phone, bike, service, branch, date, time, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (let i = 0; i < names.length; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i + 1);
      const day = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-');
      const time = `${String(9 + i % 8).padStart(2, '0')}:00`;
      insert.run(
        names[i], `555-01${String(i).padStart(2, '0')}`, bikes[i % bikes.length],
        services[i % services.length], branches[i % branches.length],
        day, time, statuses[i % statuses.length],
      );
    }
    database.exec('COMMIT');
    return names.length;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
