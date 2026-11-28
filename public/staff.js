const bookingsBody = document.querySelector('#bookings');
const message = document.querySelector('#staff-message');
const search = document.querySelector('#search');
const branchFilter = document.querySelector('#branch-filter');
const statusSummary = document.querySelector('#status-summary');
const rows = [];

function updateStatusSummary(statuses) {
  const counts = new Map(statuses.map((status) => [status, 0]));
  for (const { booking } of rows) {
    counts.set(booking.status, (counts.get(booking.status) || 0) + 1);
  }
  statusSummary.textContent = `${statuses
    .map((status) => `${counts.get(status)} ${status}`)
    .join(', ')}.`;
}

function filterBookings() {
  const term = search.value.trim().toLowerCase();
  let visible = 0;
  for (const { booking, row } of rows) {
    const matches = (!branchFilter.value || booking.branch === branchFilter.value)
      && [booking.name, booking.phone, booking.bike]
        .some((value) => value.toLowerCase().includes(term));
    row.hidden = !matches;
    if (matches) visible++;
  }
  message.textContent = rows.length === 0
    ? 'There are no bookings yet.'
    : visible === 0
      ? branchFilter.value ? 'No bookings match your filters.' : 'No bookings match your search.'
      : '';
}

search.addEventListener('input', filterBookings);
branchFilter.addEventListener('change', filterBookings);

async function saveStatus(booking, select, feedback, statuses) {
  const previousStatus = booking.status;
  select.disabled = true;
  feedback.textContent = 'Saving...';
  try {
    const response = await fetch(`/api/bookings/${booking.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: select.value }),
    });
    if (!response.ok) {
      throw new Error('Status could not be saved.');
    }
    booking.status = select.value;
    updateStatusSummary(statuses);
    feedback.textContent = 'Saved.';
  } catch (error) {
    select.value = previousStatus;
    feedback.textContent = 'Could not confirm the status change. Refresh the page and try again.';
  } finally {
    select.disabled = false;
  }
}

function addBookingRow(booking, statuses) {
  const row = document.createElement('tr');
  for (const value of [
    booking.id,
    `${booking.date} ${booking.time}`,
    booking.name,
    booking.phone,
    booking.bike,
    booking.service,
    booking.branch,
  ]) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }

  const statusCell = document.createElement('td');
  const select = document.createElement('select');
  select.setAttribute('aria-label', `Status for booking ${booking.id}`);
  for (const status of statuses) {
    select.add(new Option(status, status));
  }
  select.value = booking.status;

  const feedback = document.createElement('p');
  feedback.className = 'status-feedback';
  feedback.setAttribute('role', 'status');
  select.addEventListener('change', () => saveStatus(booking, select, feedback, statuses));
  statusCell.append(select, feedback);
  row.append(statusCell);
  bookingsBody.append(row);
  rows.push({ booking, row });
}

async function loadBookings() {
  try {
    const [bookingsResponse, statusesResponse, branchesResponse] = await Promise.all([
      fetch('/api/bookings'),
      fetch('/api/statuses'),
      fetch('/api/branches'),
    ]);
    if (!bookingsResponse.ok || !statusesResponse.ok || !branchesResponse.ok) {
      throw new Error('Could not load bookings.');
    }
    const bookings = await bookingsResponse.json();
    const statuses = await statusesResponse.json();
    const branches = await branchesResponse.json();
    for (const branch of branches) {
      branchFilter.add(new Option(branch, branch));
    }
    for (const booking of bookings) {
      addBookingRow(booking, statuses);
    }
    updateStatusSummary(statuses);
    search.disabled = false;
    branchFilter.disabled = false;
    filterBookings();
  } catch (error) {
    message.textContent = 'Could not load bookings. Please refresh the page and try again.';
  }
}

loadBookings();
