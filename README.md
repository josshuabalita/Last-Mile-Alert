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

Only do the copy the first time or you'll overwrite your keys. Don't commit `.env`.

## Keys

You don't need these to run it. Add them to `.env` if you want the feature.

- `GEMINI_API_KEY` - checks if the alert wording is confusing
- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` - browser notifications (run `npx web-push generate-vapid-keys` in backend)
- the `SMTP_` ones - email. For Gmail use `smtp.gmail.com`, port `587` and an app password with no spaces. Once set, users with an email get real emails.

SMS is fake, it just shows up in the backend terminal.

## Running it

Backend runs on http://localhost:3000

```
cd backend
npm run start:dev
```

Frontend runs on http://localhost:4200 (use a second terminal)

```
cd frontend
npm start
```

Offline mode only works on a production build.

## How we work

We work straight on `main`.

1. `git pull`
2. run npm install again if packages changed
3. make your change and add tests
4. run the checks below
5. make a small commit
6. `git pull` then `git push`
7. make sure the Actions tab on GitHub is green

## Checks before pushing

Backend:

```
npm run format
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

Frontend:

```
npx prettier --write src
npm test
npm run build
```

The Redis and database tests get skipped unless you set these first (PowerShell). Use the password from your `.env`:

```
$env:REDIS_TEST_URL = "redis://localhost:6379"
$env:DATABASE_TEST_URL = "postgresql://lastmile:change-me@localhost:5432/lastmile"
```

## Bugs

Put them in GitHub Issues with the bug label. Writing `Fixes #12` in a commit message closes issue 12.

## API

- `GET /alerts` - latest alerts
- `GET /alerts/:id` - one alert
- `POST /users` - new user with contact info and preferences
- `DELETE /users/:id` - delete the account
- `POST /sign-in/code` - send a sign-in code to an email or phone
- `POST /sign-in` - sign in with the code
- `GET /users/:id/preference` - get preferences
- `PUT /users/:id/preference` - change preferences
- `GET /users/:id/alerts` - alerts that match the user
- `GET /users/:id/deliveries` - what got sent to the user
- `GET /push/public-key` - key for notifications
- `PUT /users/:id/push-subscription` - turn on notifications

## Database

Users, alerts and delivery history are saved in PostgreSQL. The backend creates the tables when it starts (see `backend/src/database/schema.ts`). If you leave `DATABASE_URL` empty, everything stays in memory and is gone on restart.

Existing tables are not changed on startup. After editing the schema, reset your local database (this deletes the data):

```
docker compose down
docker volume rm last-mile-alert_postgres-data
docker compose up -d
```

## Testing failures

- Add `SIMULATE_FAILED_CHANNELS=web-push,email` to `.env` and restart. A user with a phone number should get the SMS instead.
- Stop the Redis container and check that sending still works.

## Folders

- `backend` - NestJS server
- `frontend` - Angular web app
- `docs` - proposal, diagrams and other documents
