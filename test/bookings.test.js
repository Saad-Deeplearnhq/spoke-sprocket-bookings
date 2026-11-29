import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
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

function booking(changes = {}) {
  return {
    name: 'Alex Rider',
    phone: '555-0101',
    bike: 'Blue road bike',
    service: 'Brake fix',
    branch: 'Downtown',
    date: `${new Date().getFullYear() + 2}-06-15`,
    time: '10:30',
    ...changes,
  };
}

test('should list the available branches', async (t) => {
  const { request } = await setup(t);
  const response = await request('/api/branches');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), ['Downtown', 'Riverside', 'Hillcrest']);
});

test('should list chain replacement as an available service', async (t) => {
  // What this does: confirm customers can choose chain replacement when booking.
  const { request } = await setup(t);
  const response = await request('/api/services');
  assert.equal(response.status, 200);
  assert.ok((await response.json()).includes('Chain replacement'));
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
  const year = new Date().getFullYear() + 2;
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

test('should show only the status for an existing booking number', async (t) => {
  const { post, patch, request } = await setup(t);
  const { id } = await (await post(booking())).json();

  let response = await request(`/api/bookings/${id}/status`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'booked' });

  await patch(id, 'ready');
  response = await request(`/api/bookings/${id}/status`);
  assert.deepEqual(await response.json(), { status: 'ready' });
});

test('should reject invalid and unknown booking numbers when checking status', async (t) => {
  const { request } = await setup(t);
  for (const value of ['abc', '1.5', '-1', '1e3']) {
    const response = await request(`/api/bookings/${value}/status`);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /booking number/);
  }
  const response = await request('/api/bookings/9999/status');
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /booking number/);
});
