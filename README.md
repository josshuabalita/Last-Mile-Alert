# Last Mile Alert

Our CPSC 3720 project. It gets emergency alerts from public feeds, checks if they are clear, and sends them to the people they matter to. It should keep working if a feed or a way of sending fails.

Team: Josshua Balita and Logan Buye

## What you need

- Node.js 24.15 or newer
- Docker Desktop
- Git

## Setup

Open Docker Desktop first, then run these from the project folder:

```
cp .env.example .env
docker compose up -d
npm install --prefix backend
npm install --prefix frontend
```

Put your own keys and passwords in `.env`. Don't commit that file.

## Running it

Backend (http://localhost:3000):

```
cd backend
npm run start:dev
```

Frontend (http://localhost:4200), in a second terminal:

```
cd frontend
npm start
```

## Tests

Run `npm test` inside `backend` or `frontend`.

## Folders

- `backend` - NestJS server
- `frontend` - Angular web app
- `docs` - proposal, diagrams and other documents
