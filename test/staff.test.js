import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { branches, statuses } from '../choices.js';

class Element extends EventTarget {
  constructor() {
    super();
    this.children = [];
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = true;
  }

  append(...children) {
    this.children.push(...children);
  }

  add(option) {
    this.children.push(option);
  }

  setAttribute() {}
}

test('should show booking counts above filters and apply branch and search filters', async () => {
  // What this does: confirm the status counts are visible at the top and match loaded bookings.
  const staffPage = await readFile(new URL('../public/staff.html', import.meta.url), 'utf8');
  const summaryIndex = staffPage.indexOf('id="status-summary"');
  const filtersIndex = staffPage.indexOf('class="booking-filters"');
  assert.ok(summaryIndex >= 0, 'Status summary must exist');
  assert.ok(filtersIndex > summaryIndex, 'Status summary must appear above filters');

  const elements = Object.fromEntries(
    ['bookings', 'staff-message', 'search', 'branch-filter', 'status-summary']
      .map((id) => [id, new Element()]),
  );
  const bookings = [
    { id: 1, name: 'Alex', phone: '111', bike: 'Blue bike', branch: 'Downtown', status: 'booked' },
    { id: 2, name: 'Blair', phone: '222', bike: 'Blue bike', branch: 'Riverside', status: 'ready' },
    { id: 3, name: 'Casey', phone: '333', bike: 'Red bike', branch: 'Hillcrest', status: 'booked' },
  ];
  const responses = {
    '/api/bookings': bookings,
    '/api/statuses': statuses,
    '/api/branches': branches,
  };
  const source = await readFile(new URL('../public/staff.js', import.meta.url), 'utf8');
  runInNewContext(source, {
    document: {
      querySelector: (selector) => elements[selector.slice(1)],
      createElement: () => new Element(),
    },
    Option: class {
      constructor(text, value) {
        this.text = text;
        this.value = value;
      }
    },
    fetch: async (url) => {
      assert.ok(Object.hasOwn(responses, url), `Unexpected request: ${url}`);
      return { ok: true, json: async () => responses[url] };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));

  const search = elements.search;
  const branch = elements['branch-filter'];
  const visibleIds = () => elements.bookings.children
    .filter((row) => !row.hidden)
    .map((row) => row.children[0].textContent);

  assert.deepEqual(branch.children.map((option) => option.value), branches);
  assert.equal(branch.disabled, false);
  assert.deepEqual(visibleIds(), [1, 2, 3]);
  assert.equal(elements['status-summary'].textContent, '2 booked, 0 in progress, 1 ready, 0 collected.');

  branch.value = 'Riverside';
  branch.dispatchEvent(new Event('change'));
  assert.deepEqual(visibleIds(), [2]);

  search.value = ' BLUE ';
  search.dispatchEvent(new Event('input'));
  assert.deepEqual(visibleIds(), [2]);

  branch.value = 'Hillcrest';
  branch.dispatchEvent(new Event('change'));
  assert.deepEqual(visibleIds(), []);
  assert.equal(elements['staff-message'].textContent, 'No bookings match your filters.');

  branch.value = '';
  branch.dispatchEvent(new Event('change'));
  assert.deepEqual(visibleIds(), [1, 2]);

  search.value = '';
  search.dispatchEvent(new Event('input'));
  assert.deepEqual(visibleIds(), [1, 2, 3]);
  assert.equal(elements['staff-message'].textContent, '');

  branch.value = 'Downtown';
  branch.dispatchEvent(new Event('change'));
  assert.deepEqual(visibleIds(), [1]);
});
