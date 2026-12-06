# Last Mile Alert

Our CPSC 3720 project. It gets emergency alerts from public feeds, checks if they are clear, and sends them to the people they matter to. It should keep working if a feed or a way of sending fails.

Team: Josshua Balita and Logan Buye

## What you need

- Node.js 24.15 or newer
- Docker Desktop (for PostgreSQL and Redis)
- Git

## Setup

Open Docker Desktop, then run this from the project folder:

```
cp .env.example .env
docker compose up -d
npm install --prefix backend
npm install --prefix frontend
```

Only do the copy the first time or you'll overwrite your keys. You don't need any keys to run it.

## Run it

You need two terminals.

Terminal 1 (backend, http://localhost:3000):

```
cd backend
npm run start:dev
```

Terminal 2 (frontend):

```
cd frontend
npm start
```

Then open http://localhost:4200

## Try it

1. Sign up with a phone number, for example `+1 403 555 0100`. Pick a town.
2. To see more alerts, set the radius to 2000 km and severity to Minor.
3. "My alerts" shows what matches you. "All alerts" shows everything from the feeds. Give it a minute the first time.
4. Click an alert to see the map, the guidance and the quality report.
5. Change your settings under Preferences and see your list change.
6. Sign out, then sign in again with your phone number. The code shows up in the backend terminal (the SMS is fake).
7. Delete the account at the bottom of Preferences.

There are no passwords. Alerts depend on what is happening right now, so your list may look different from ours.

## Run the tests

Backend:

```
cd backend
npm test
npm run test:e2e
```

Frontend:

```
cd frontend
npm test
```

You should get 153 backend unit tests, 28 end to end tests and 76 frontend tests, all passing.

15 of the end to end tests need Redis and the database, and get skipped unless you set these first. Use the password from your `.env`.

PowerShell:

```
$env:REDIS_TEST_URL = "redis://localhost:6379"
$env:DATABASE_TEST_URL = "postgresql://lastmile:change-me@localhost:5432/lastmile"
```

Mac or Linux:

```
export REDIS_TEST_URL=redis://localhost:6379
export DATABASE_TEST_URL=postgresql://lastmile:change-me@localhost:5432/lastmile
```

## Try the offline mode

This only works on a production build. Stop `npm start`, keep the backend running, then:

```
cd frontend
npm run build
npx serve -s dist/frontend/browser -l 4200
```

Open http://localhost:4200, sign in and wait about 30 seconds. Click Refresh, then turn on Offline in the browser dev tools (Network tab) and reload. Your alerts should still be there.

## Try a failed channel

The quickest way is the tests, from `backend`:

```
npm test -- delivery
```

To see it live, add `SIMULATE_FAILED_CHANNELS=web-push,email` to `.env`, restart the backend and sign up with both an email and a phone number. When a new alert matches you, email fails and the SMS shows up in the backend terminal. This can take a while since it needs a new alert.

## Keys (optional)

Add these to `.env` if you want the feature. Don't commit `.env`.

- `GEMINI_API_KEY` - checks if the alert wording is confusing. Without it only the simple rules run.
- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` - browser notifications (run `npx web-push generate-vapid-keys` in backend)
- the `SMTP_` ones - email alerts and email sign in codes. For Gmail use `smtp.gmail.com`, port `587` and an app password with no spaces.
- `APP_URL` - where the map link in alert emails points. Defaults to http://localhost:4200

## API

- `GET /alerts` - latest alerts
- `GET /alerts/:id` - one alert
- `POST /users` - new user with contact info and preferences
- `DELETE /users/:id` - delete the account
- `POST /sign-in/code` - send a sign in code to an email or phone
- `POST /sign-in` - sign in with the code
- `GET /users/:id/preference` - get preferences
- `PUT /users/:id/preference` - change preferences
- `GET /users/:id/alerts` - alerts that match the user
- `GET /users/:id/deliveries` - what got sent to the user
- `GET /push/public-key` - key for notifications
- `PUT /users/:id/push-subscription` - turn on notifications

## Database

Users, alerts and delivery history are saved in PostgreSQL. The backend creates the tables when it starts (see `backend/src/database/schema.ts`). If you leave `DATABASE_URL` empty, everything stays in memory and is gone on restart.

Existing tables are not changed on startup. If the backend complains about a missing column, reset your database (this deletes the data):

```
docker compose down
docker volume rm last-mile-alert_postgres-data
docker compose up -d
```

## How we work

We work straight on `main`: pull, make the change and its tests, run the checks, small commit, push, and make sure GitHub Actions is green.

Checks for backend: `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`.

Checks for frontend: `npx prettier --write src`, `npm test`, `npm run build`.

Bugs go in GitHub Issues with the bug label.

## Folders

- `backend` - NestJS server
- `frontend` - Angular web app
- `docs` - proposal and diagrams
