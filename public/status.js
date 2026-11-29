const form = document.querySelector('#status-form');
const input = document.querySelector('#booking-number');
const message = document.querySelector('#message');
let latestSubmission = 0;

form.addEventListener('submit', async (event) => {
  // What this does: looks up the booking number and shows its status or a helpful message.
  event.preventDefault();
  const submission = ++latestSubmission;
  message.textContent = '';
  const number = input.value.trim();

  if (!number) {
    message.textContent = 'Please enter your booking number.';
    input.focus();
    return;
  }
  if (!/^\d{1,15}$/.test(number)) {
    message.textContent = 'Your booking number should use digits only, for example 12.';
    input.focus();
    return;
  }

  try {
    const response = await fetch(`/api/bookings/${number}/status`);
    if (submission !== latestSubmission) return;
    const data = await response.json();
    if (submission !== latestSubmission) return;
    if (!response.ok) {
      message.textContent = data.error || 'Something went wrong. Please try again.';
      input.focus();
      return;
    }
    message.textContent = `Your booking status is: ${data.status}.`;
  } catch (error) {
    if (submission === latestSubmission) {
      message.textContent = 'We could not check your booking right now. Please check your connection and try again.';
    }
  }
});
