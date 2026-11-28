# Spoke & Sprocket repair bookings

A small web app for our three bike-repair shops. Customers book a repair online, and staff see every booking and move it from booked to collected.

## Tech
- Node 24, Express, and Node's built-in `node:sqlite` module for the database. No other database packages.
- Plain HTML, CSS and JavaScript pages in a `public` folder, served by Express. No framework, no build step. Use ES modules.
- Keep the code short and add plain-English comments, because the people reading it are beginners.

## Customers
- A form to book a repair: name, phone, bike (free text, e.g. "Blue Trek road bike"), service, shop branch, date and time.
- Services: Basic tune-up, Brake fix, Tyre change, Chain replacement, Gear adjustment, Wheel truing.
- Branches: Downtown, Riverside, Hillcrest.
- After booking they see a thank-you message with their booking number. If something is missing they see a clear message.

## Staff
- A separate page that lists all bookings, soonest first.
- Each booking has a status: booked, in progress, ready or collected. New bookings start as "booked".
- Staff change the status from a dropdown on each row and it saves straight away.
- A search box filters by customer name, phone or bike as you type.

## API and data
- Routes under `/api`: list bookings (with optional search), get one booking, create a booking, change a booking's status, and get the lists of services, branches and statuses.
- Check the input on the server: return a 400 error with a readable message if it is wrong, and 404 if a booking does not exist.
- A seed script that adds about 20 made-up bookings with a mix of statuses. If the database is empty when the app starts, fill it with the sample bookings.

## Running
- `npm start` starts it on port 3000.
- `npm test` runs tests with Node's built-in `node:test` (no extra test libraries) using a throw-away in-memory database.
