import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createApp } from '../app.js';
import { openDatabase } from '../database.js';
import { seedIfEmpty } from '../sample-bookings.js';

async function setup(t) {
  const database = openDatabase(':memory:');
  const server = createApp(database).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    database.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options) => fetch(base + path, options);
  const post = (body) => request('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const patch = (id, status) => request(`/api/bookings/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return { database, request, post, patch };
}

function bookingYear() {
  // What this does: keep the existing booking examples on days when the shop is open.
  let year = new Date().getFullYear() + 2;
  while (new Date(year, 5, 1).getDay() === 0 || new Date(year, 6, 1).getDay() === 0) year++;
  return year;
}

function booking(changes = {}) {
  return {
    name: 'Alex Rider',
    phone: '555-0101',
    bike: 'Blue road bike',
    service: 'Brake fix',
    branch: 'Downtown',
    date: `${bookingYear()}-06-15`,
    time: '10:30',
    ...changes,
  };
}

test('should omit Sundays when choosing days in a month', async (t) => {
  // What this does: check the day choices after changing or clearing the month.
  await setup(t);
  const month = new EventTarget();
  month.value = '';
  const date = {
    children: [],
    add(option) { this.children.push(option); },
    replaceChildren(...options) { this.children = options; },
  };
  const form = {
    elements: { service: { add() {} }, branch: { add() {} } },
    addEventListener() {},
  };
  const elements = { 'booking-form': form, message: {}, submit: {}, month, date };
  const source = await readFile(new URL('../public/booking.js', import.meta.url), 'utf8');
  runInNewContext(source, {
    document: { querySelector: (selector) => elements[selector.slice(1)] },
    Option: class {
      constructor(text, value) {
        // What this does: represent a choice in the day list.
        this.text = text;
        this.value = value;
      }
    },
    fetch: async () => ({ ok: true, json: async () => [] }),
  });

  for (const chosenMonth of ['2028-02', '2028-03']) {
    month.value = chosenMonth;
    month.dispatchEvent(new Event('input'));
    const choices = date.children.slice(1).map((option) => option.value);
    const expected = [];
    for (let day = 1; day <= 31; day++) {
      const value = `${chosenMonth}-${String(day).padStart(2, '0')}`;
      const parsed = new Date(`${value}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
          && parsed.getUTCDay() !== 0) expected.push(value);
    }
    assert.deepEqual(choices, expected);
  }
  month.value = '';
  month.dispatchEvent(new Event('change'));
  assert.deepEqual(date.children.map((option) => option.value), ['']);
});

test('should reject Sunday bookings and accept the surrounding days', async (t) => {
  // What this does: check the shop closure without blocking Saturday or Monday.
  const { post, request } = await setup(t);
  const sunday = new Date();
  sunday.setDate(sunday.getDate() + 14 + (7 - sunday.getDay()) % 7);
  const dateFor = (offset) => {
    // What this does: format a nearby local calendar day for a booking.
    const day = new Date(sunday);
    day.setDate(day.getDate() + offset);
    return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'),
      String(day.getDate()).padStart(2, '0')].join('-');
  };
  const response = await post(booking({ date: dateFor(0) }));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /closed on sundays/i);
  assert.deepEqual(await (await request('/api/bookings')).json(), []);
  assert.equal((await post(booking({ date: dateFor(-1) }))).status, 201);
  assert.equal((await post(booking({ date: dateFor(1) }))).status, 201);
});

test('should list the available branches', async (t) => {
  const { request } = await setup(t);
  const response = await request('/api/branches');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), ['Downtown', 'Riverside', 'Hillcrest']);
});

test('creates and retrieves a booking with its saved number and default status', async (t) => {
  const { request, post } = await setup(t);
  const response = await post(booking({ name: '  Alex Rider  ' }));
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const saved = await (await request(`/api/bookings/${id}`)).json();
  assert.deepEqual(saved, { id, ...booking(), status: 'booked' });
  assert.equal((await request('/api/bookings/999999')).status, 404);
});

test('reports booking counts for every branch', async (t) => {
  // What this does: check branch counts before and after creating bookings.
  const { request, post, patch } = await setup(t);
  const empty = await request('/api/stats');
  assert.equal(empty.status, 200);
  assert.deepEqual(await empty.json(), [
    { branch: 'Downtown', count: 0 },
    { branch: 'Riverside', count: 0 },
    { branch: 'Hillcrest', count: 0 },
  ]);

  const first = await post(booking());
  assert.equal(first.status, 201);
  const { id } = await first.json();
  assert.equal((await patch(id, 'collected')).status, 200);
  assert.equal((await post(booking())).status, 201);
  assert.equal((await post(booking({ branch: 'Riverside' }))).status, 201);
  assert.deepEqual(await (await request('/api/stats')).json(), [
    { branch: 'Downtown', count: 2 },
    { branch: 'Riverside', count: 1 },
    { branch: 'Hillcrest', count: 0 },
  ]);
});

test('rejects missing fields, invalid choices and invalid or past appointments', async (t) => {
  const { request, post } = await setup(t);
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  const cases = [
    [booking({ name: '   ' }), /name/i],
    [booking({ phone: null }), /phone/i],
    [booking({ service: 'Mystery repair' }), /service/i],
    [booking({ branch: 'Elsewhere' }), /branch/i],
    [booking({ date: '2000-01-01' }), /future date and time/i],
    [booking({ date: today, time: '00:00' }), /future date and time/i],
    [booking({ date: `${new Date().getFullYear() + 2}-02-30` }), /future date and time/i],
    [booking({ time: '24:00' }), /future date and time/i],
    [booking({ time: '09:75' }), /future date and time/i],
    [booking({ date: 'tomorrow' }), /future date and time/i],
  ];
  for (const [input, message] of cases) {
    const response = await post(input);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, message);
  }
  const malformed = await request('/api/bookings', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.match((await malformed.json()).error, /valid booking details/i);
  assert.deepEqual(await (await request('/api/bookings')).json(), []);
});

test('lists soonest first and searches name, phone and bike as literal text', async (t) => {
  const { request, post } = await setup(t);
  const year = bookingYear();
  for (const input of [
    booking({ name: 'Taylor', phone: '123-456', bike: 'Red bike', date: `${year}-07-01`, time: '12:00' }),
    booking({ name: 'Élodie', phone: '789-000', bike: 'Blue 100% bike', date: `${year}-06-01`, time: '10:00' }),
    booking({ name: 'Casey', phone: '789-123', bike: 'Green bike', date: `${year}-06-01`, time: '09:00' }),
  ]) {
    assert.equal((await post(input)).status, 201);
  }
  const search = async (term) => (await request(`/api/bookings?search=${encodeURIComponent(term)}`)).json();
  assert.deepEqual((await search('')).map((item) => item.name), ['Casey', 'Élodie', 'Taylor']);
  assert.deepEqual((await search('ÉLOD')).map((item) => item.name), ['Élodie']);
  assert.deepEqual((await search('789')).map((item) => item.name), ['Casey', 'Élodie']);
  assert.deepEqual((await search('BLUE')).map((item) => item.name), ['Élodie']);
  assert.deepEqual((await search('%')).map((item) => item.name), ['Élodie']);
  assert.deepEqual(await search('no match'), []);
  assert.equal((await request('/api/bookings?search=a&search=b')).status, 400);
});

test('saves valid status changes and rejects invalid or missing bookings', async (t) => {
  const { request, post, patch } = await setup(t);
  const { id } = await (await post(booking())).json();
  assert.equal((await patch(id, 'collected')).status, 200);
  assert.equal((await patch(id, 'in progress')).status, 200);
  assert.equal((await (await request(`/api/bookings/${id}`)).json()).status, 'in progress');
  const invalid = await patch(id, 'unknown');
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /valid status/i);
  assert.equal((await patch(999999, 'ready')).status, 404);
  assert.equal((await (await request(`/api/bookings/${id}`)).json()).status, 'in progress');
});

test('seeds only an empty database with varied sample bookings', async (t) => {
  const { database, request } = await setup(t);
  assert.deepEqual(await (await request('/api/bookings')).json(), []);
  assert.equal(seedIfEmpty(database), 20);
  const seeded = await (await request('/api/bookings')).json();
  assert.equal(seeded.length, 20);
  assert.deepEqual(new Set(seeded.map((item) => item.status)), new Set(['booked', 'in progress', 'ready', 'collected']));
  assert.equal(new Set(seeded.map((item) => item.branch)).size, 3);
  assert.equal(new Set(seeded.map((item) => item.service)).size, 6);
  assert.ok(seeded.every((item) => new Date(`${item.date}T${item.time}`).getTime() > Date.now()));
  assert.equal(seedIfEmpty(database), 0);
  assert.equal((await (await request('/api/bookings')).json()).length, 20);
});

test('rolls back sample bookings if seeding fails', async (t) => {
  const { database } = await setup(t);
  database.exec(`
    CREATE TRIGGER reject_sample BEFORE INSERT ON bookings
    WHEN NEW.name = 'Jordan Hill'
    BEGIN SELECT RAISE(ABORT, 'Sample rejected'); END
  `);
  assert.throws(() => seedIfEmpty(database), /Sample rejected/);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM bookings').get().count, 0);
});

test('does not seed a database containing a real booking', async (t) => {
  const { database, post, request } = await setup(t);
  assert.equal((await post(booking())).status, 201);
  assert.equal(seedIfEmpty(database), 0);
  assert.equal((await (await request('/api/bookings')).json()).length, 1);
});
