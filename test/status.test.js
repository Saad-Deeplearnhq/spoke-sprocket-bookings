import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('should ignore older status lookups after a newer submission', async () => {
  // What this does: confirm that an older lookup cannot overwrite validation or a newer result.
  const listeners = {};
  const elements = {
    '#status-form': {
      addEventListener(type, listener) {
        // What this does: save the submit handler so the test can trigger it.
        listeners[type] = listener;
      },
    },
    '#booking-number': {
      value: '',
      focus() {
        // What this does: stand in for focusing the booking number field.
      },
    },
    '#message': { textContent: '' },
  };
  const requests = [];
  const source = await readFile(new URL('../public/status.js', import.meta.url), 'utf8');
  runInNewContext(source, {
    document: {
      querySelector(selector) {
        // What this does: return the mocked page element for a selector.
        return elements[selector];
      },
    },
    fetch(url) {
      // What this does: keep each lookup pending so the test can resolve them out of order.
      return new Promise((resolve, reject) => {
        // What this does: save the lookup's completion controls.
        requests.push({ url, resolve, reject });
      });
    },
  });
  const submit = () => {
    // What this does: trigger the page's submit handler.
    return listeners.submit({
      preventDefault() {
        // What this does: stand in for preventing the browser's form submission.
      },
    });
  };

  elements['#booking-number'].value = '123';
  const olderResult = submit();
  elements['#booking-number'].value = '';
  await submit();
  assert.equal(elements['#message'].textContent, 'Please enter your booking number.');
  requests[0].resolve({
    ok: true,
    json: async () => {
      // What this does: return the older lookup's status.
      return { status: 'ready' };
    },
  });
  await olderResult;
  assert.equal(elements['#message'].textContent, 'Please enter your booking number.');

  elements['#booking-number'].value = '123';
  const olderError = submit();
  elements['#booking-number'].value = '456';
  const latestResult = submit();
  requests[2].resolve({
    ok: true,
    json: async () => {
      // What this does: return the latest lookup's status.
      return { status: 'collected' };
    },
  });
  await latestResult;
  requests[1].reject(new Error('Older lookup failed'));
  await olderError;
  assert.equal(elements['#message'].textContent, 'Your booking status is: collected.');
});
