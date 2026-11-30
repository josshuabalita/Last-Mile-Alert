# Last Mile Alert

Our CPSC 3720 project. It gets emergency alerts from public feeds, checks if they are clear, and sends them to the people they matter to. It should keep working if a feed or a way of sending fails.

Team: Josshua Balita and Logan Buye

## What you need

- Node.js 24.15 or newer
- Docker Desktop (for Redis)
- Git

## Setup

Open Docker Desktop, then run this from the project folder:

```
cp .env.example .env
docker compose up -d redis
npm install --prefix backend
npm install --prefix frontend
```

Only do the copy the first time or you'll overwrite your keys. Don't commit `.env`.

## Keys

You don't need these to run it. Add them to `.env` if you want the feature.

- `GEMINI_API_KEY` - checks if the alert wording is confusing
- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` - browser notifications (run `npx web-push generate-vapid-keys` in backend)
- the `SMTP_` ones - email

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

The Redis tests get skipped unless you set this first (PowerShell):

```
$env:REDIS_TEST_URL = "redis://localhost:6379"
```

## Bugs

Put them in GitHub Issues with the bug label. Writing `Fixes #12` in a commit message closes issue 12.

## API

- `GET /alerts` - latest alerts
- `GET /alerts/:id` - one alert
- `POST /users` - new user with contact info and preferences
- `GET /users/:id/preference` - get preferences
- `PUT /users/:id/preference` - change preferences
- `GET /users/:id/alerts` - alerts that match the user
- `GET /users/:id/deliveries` - what got sent to the user
- `GET /push/public-key` - key for notifications
- `PUT /users/:id/push-subscription` - turn on notifications

No database yet, so users and alerts are gone when the backend restarts.

## Testing failures

- Add `SIMULATE_FAILED_CHANNELS=web-push,email` to `.env` and restart. A user with a phone number should get the SMS instead.
- Stop the Redis container and check that sending still works.

## Folders

- `backend` - NestJS server
- `frontend` - Angular web app
- `docs` - proposal, diagrams and other documents
