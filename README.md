# Spoke & Sprocket - Repair Bookings (starter)

This folder is almost empty on purpose. In Section 5 we build the whole app with GitHub Copilot in agent mode.

## The goal

Spoke & Sprocket is a small chain of bike-repair shops with three branches: Downtown, Riverside and Hillcrest.
Today bookings are taken by phone and written on paper. We want a small web app instead:

- **Customers** book a repair: name, phone, bike, service, shop branch, date and time.
- **Staff** see all bookings, search them, and change each one's status: booked, in progress, ready, collected.

## The rules

- Node 24, Express, and the SQLite database that is built into Node (`node:sqlite`).
- Plain HTML, CSS and JavaScript pages, served by Express. No framework.
- `npm start` runs it on http://localhost:3000.
- `npm test` runs a few automatic checks with Node's built-in test runner.

In lecture 5-2 we write the full requirements in `REQUIREMENTS.md` together.
The finished app is in the `finished` folder of this section's download, if you want to compare.

## Run the booking page

With Node 24 installed, run `npm install` once, then `npm start` and open
http://localhost:3000. Bookings are saved in `bookings.sqlite` in the project
folder and survive server restarts. Bookings made before database storage was
added were temporary and are not transferred.

Open the **Staff bookings** link on the booking page to view bookings and change
their statuses. Status changes save immediately; the search box filters by name,
phone or bike, and the branch dropdown can be used alongside it. The staff page
has no login or access control, so it should only be used in a trusted environment.

To check saved bookings, visit http://localhost:3000/api/bookings, or append a
booking number (for example, http://localhost:3000/api/bookings/1) to view one
booking.

Customers can open the **Check repair status** link on the booking page, enter
the booking number they were given and see whether the booking is booked, in
progress, ready or collected. The page and its API
(`GET /api/bookings/:id/status`) return only the status, not the customer's
name, phone number or bike. Booking numbers are sequential and can be guessed,
so this is not a login and should not be treated as private or secure.

An empty database is automatically filled with 20 fictional sample bookings on
startup. You can also run `npm run seed`; it adds samples only if there are no
bookings and never replaces existing ones.

Run `npm test` for automated checks using temporary in-memory databases.
Appointments must be in the future, using the server's local date and time.