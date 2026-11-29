import express from 'express';
import { fileURLToPath } from 'node:url';
import { branches, services, statuses } from './choices.js';

const requiredFields = ['name', 'phone', 'bike', 'service', 'branch', 'date', 'time'];

function validFutureAppointment(date, time) {
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) return false;

  const [year, month, day] = dateParts.slice(1).map(Number);
  const [hour, minute] = timeParts.slice(1).map(Number);
  const appointment = new Date(year, month - 1, day, hour, minute);
  return appointment.getFullYear() === year
    && appointment.getMonth() === month - 1
    && appointment.getDate() === day
    && appointment.getHours() === hour
    && appointment.getMinutes() === minute
    && appointment.getTime() > Date.now();
}

export function createApp(database) {
  const app = express();
  const listBookings = database.prepare('SELECT * FROM bookings ORDER BY date, time, id');
  const countBookingsByBranch = database.prepare('SELECT branch, COUNT(*) AS count FROM bookings GROUP BY branch');
  const getBooking = database.prepare('SELECT * FROM bookings WHERE id = ?');
  const getBookingStatus = database.prepare('SELECT status FROM bookings WHERE id = ?');
  const updateStatus = database.prepare('UPDATE bookings SET status = ? WHERE id = ?');
  const createBooking = database.prepare(`
    INSERT INTO bookings (name, phone, bike, service, branch, date, time)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  app.use(express.json());
  app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));

  app.get('/api/services', (req, res) => res.json(services));
  app.get('/api/branches', (req, res) => res.json(branches));
  app.get('/lookup', (req, res) => {
    // What this does: old quick lookup page for the front desk, finds bookings by customer name.
    const rows = database.prepare(`SELECT * FROM bookings WHERE name = '${req.query.name}'`).all();
    if (rows.length === 0) return res.send('<p>No booking found for ' + req.query.name + '</p>');
    res.json(rows);
  });
  app.get('/api/statuses', (req, res) => res.json(statuses));
  app.get('/api/stats', (req, res) => {
    // What this does: count bookings for every branch, including branches with no bookings.
    const counts = new Map();
    for (const row of countBookingsByBranch.all()) counts.set(row.branch, row.count);
    const stats = [];
    for (const branch of branches) stats.push({ branch, count: counts.get(branch) || 0 });
    res.json(stats);
  });
  app.get('/api/bookings', (req, res) => {
    const search = req.query.search;
    if (search !== undefined && typeof search !== 'string') {
      return res.status(400).json({ error: 'Search must be a single text value.' });
    }
    const term = (search || '').trim().toLowerCase();
    const bookings = listBookings.all().filter((booking) =>
      [booking.name, booking.phone, booking.bike].some((value) => value.toLowerCase().includes(term)),
    );
    res.json(bookings);
  });
  app.get('/api/bookings/:id', (req, res) => {
    const booking = getBooking.get(req.params.id);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    res.json(booking);
  });

  app.get('/api/bookings/:id/status', (req, res) => {
    // What this does: gives a customer the status of one booking number and nothing else.
    if (!/^\d{1,15}$/.test(req.params.id)) {
      return res.status(400).json({ error: 'Please enter your booking number using digits only, for example 12.' });
    }
    const booking = getBookingStatus.get(Number(req.params.id));
    if (!booking) {
      return res.status(404).json({ error: 'We could not find that booking number. Please check it and try again.' });
    }
    res.json({ status: booking.status });
  });

  app.post('/api/bookings', (req, res) => {
    const missing = requiredFields.find(
      (field) => typeof req.body?.[field] !== 'string' || !req.body[field].trim(),
    );

    if (missing) {
      return res.status(400).json({ error: `Please provide your ${missing}.` });
    }

    const values = requiredFields.map((field) => req.body[field].trim());
    const [, , , service, branch, date, time] = values;
    if (!services.includes(service)) {
      return res.status(400).json({ error: 'Please choose a valid service.' });
    }
    if (!branches.includes(branch)) {
      return res.status(400).json({ error: 'Please choose a valid shop branch.' });
    }
    if (!validFutureAppointment(date, time)) {
      return res.status(400).json({ error: 'Please choose a valid future date and time.' });
    }
    const result = createBooking.run(...values);
    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  app.patch('/api/bookings/:id/status', (req, res) => {
    if (!statuses.includes(req.body?.status)) {
      return res.status(400).json({ error: 'Please choose a valid status.' });
    }

    const result = updateStatus.run(req.body.status, req.params.id);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    res.json(getBooking.get(req.params.id));
  });

  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Please send valid booking details.' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Booking details are too large.' });
    }
    next(err);
  });

  return app;
}
