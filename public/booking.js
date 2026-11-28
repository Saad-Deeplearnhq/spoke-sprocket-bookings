const form = document.querySelector('#booking-form');
const message = document.querySelector('#message');
const submitButton = document.querySelector('#submit');
const month = document.querySelector('#month');
const date = document.querySelector('#date');

function updateDays() {
  // What this does: offer every day in the chosen month except Sundays.
  date.replaceChildren(new Option('Choose a day', ''));
  if (!/^\d{4}-\d{2}$/.test(month.value)) return;

  const [year, monthNumber] = month.value.split('-').map(Number);
  for (let day = 1; day <= 31; day++) {
    const calendarDay = new Date(0);
    calendarDay.setUTCFullYear(year, monthNumber - 1, day);
    if (calendarDay.getUTCMonth() !== monthNumber - 1) break;
    if (calendarDay.getUTCDay() !== 0) {
      date.add(new Option(String(day), `${month.value}-${String(day).padStart(2, '0')}`));
    }
  }
}

month.addEventListener('input', updateDays);
month.addEventListener('change', updateDays);

async function loadChoices() {
  try {
    const [servicesResponse, branchesResponse] = await Promise.all([
      fetch('/api/services'),
      fetch('/api/branches'),
    ]);
    if (!servicesResponse.ok || !branchesResponse.ok) {
      throw new Error('Could not load booking options. Please refresh the page and try again.');
    }

    const services = await servicesResponse.json();
    const branches = await branchesResponse.json();
    for (const [field, choices] of [['service', services], ['branch', branches]]) {
      const select = form.elements[field];
      for (const choice of choices) {
        select.add(new Option(choice, choice));
      }
    }
    submitButton.disabled = false;
  } catch (error) {
    message.textContent = 'Could not load booking options. Please refresh the page and try again.';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';

  const invalidField = [...form.elements].find((field) => field.required && !field.validity.valid);
  if (invalidField) {
    const label = form.querySelector(`label[for="${invalidField.id}"]`).textContent;
    message.textContent = `Please provide a valid ${label.toLowerCase()}.`;
    invalidField.focus();
    return;
  }

  const booking = Object.fromEntries(new FormData(form));
  submitButton.disabled = true;
  try {
    const response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(booking),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Could not submit your booking. Please try again.');
    }
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || 'Could not submit your booking. Please try again.');
    }
    message.textContent = `Thank you! Your booking number is ${result.id}.`;
    form.reset();
    updateDays();
  } catch (error) {
    message.textContent = error instanceof TypeError
      ? 'Could not reach the server. Please try again.'
      : error.message;
  } finally {
    submitButton.disabled = false;
  }
});

loadChoices();
