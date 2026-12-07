# TripPocket

TripPocket is a travel budget planner for managing trips, recording expenses and viewing budget summaries. All monetary amounts use LKR. It runs with a single demo user and has no login.

## Technology

- Frontend: React and Vite
- Backend: Node.js and Express
- Database: MongoDB and Mongoose

The frontend and backend are separate projects, each with its own dependencies and environment file.

## Features

- Create, view, edit and delete trips with a destination, dates and budget.
- Open a trip to add, edit and delete its expenses, and search or filter them by title, category and date.
- Use the Food, Transport, Accommodation, Activities and Other expense categories.
- See the budget, total spent, remaining balance, a progress bar, category totals and an over-budget warning.
- The budget summary refreshes after an expense is added, edited or deleted.
- A trip cannot be deleted while it still has expenses.

The selected trip is kept in the page address (`#/trips/<id>`), so refreshing the browser keeps the same trip open.

## Folder structure

```text
TripPocket/
├── frontend/
│   ├── src/
│   │   ├── components/       # Trips, trip details, expenses and budget summary
│   │   ├── services/api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── app.css
│   │   └── styles.css
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── config/db.js
│   ├── controllers/
│   ├── models/
│   ├── routes/
│   ├── scripts/seedTrips.js
│   ├── utils/tripInput.js
│   ├── app.js
│   ├── server.js
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

Backend requests pass through routes and controllers, which use models to access MongoDB. Frontend components use `services/api.js` to call the backend.

## Prerequisites

- Node.js 22.12 or newer and npm
- A running local MongoDB instance or an accessible MongoDB Atlas database

## Backend setup

Open a terminal in the project folder:

```sh
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` and configure:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/trippocket
```

For MongoDB Atlas, replace `MONGODB_URI` with your connection string.

From the `backend` folder, run:

```sh
npm run dev
```

The backend connects to MongoDB before listening at `http://localhost:5000`. Check the API and database status at `http://localhost:5000/api/health`.

If startup fails, check that MongoDB is running and that the connection string and database network access are correct.

### Sample data (optional)

From the `backend` folder, `npm run seed:trips` creates three sample trips. Running it again resets any trip with the same name to the sample values, so check with your team before using it on a shared database.

## Frontend setup

Open a second terminal in the project folder:

```sh
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env` and configure:

```env
VITE_API_URL=http://localhost:5000/api
```

From the `frontend` folder, run:

```sh
npm run dev
```

Open `http://localhost:5173` to see the My Trips screen.

## API routes

All routes use the `/api` prefix.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | API and database status |
| GET, POST | `/trips` | List or create trips |
| GET, PUT, DELETE | `/trips/:id` | View, update or delete a trip |
| GET, POST | `/trips/:tripId/expenses` | List or create trip expenses |
| PUT, DELETE | `/expenses/:id` | Update or delete an expense |
| GET | `/trips/:tripId/summary` | Budget and spending totals |
| GET | `/trips/:tripId/category-summary` | Spending by category |

Response format: `{ "data": ... }` for success and `{ "error": { "message": "..." } }` for errors. Deleting an expense returns `204` with no body.

### Trip API

`POST /trips` needs every field below. `PUT /trips/:id` accepts any subset of them.

```json
{
  "name": "Kandy Weekend",
  "destination": "Kandy",
  "startDate": "2026-12-05",
  "endDate": "2026-12-08",
  "budget": 45000
}
```

| Field | Rules |
| --- | --- |
| `name`, `destination` | Text, up to 100 characters |
| `startDate`, `endDate` | Real dates as `YYYY-MM-DD`; `endDate` on or after `startDate` |
| `budget` | Number greater than zero, in LKR |

| Status | Meaning |
| --- | --- |
| 200 / 201 | Success / trip created |
| 400 | Invalid trip id or field values. Field errors include `error.details` as `{ field: message }` |
| 404 | Trip not found |
| 409 | Trip cannot be deleted because it still has expenses |

### Expense API

`POST /trips/:tripId/expenses` and `PUT /expenses/:id` both need every field below.

```json
{
  "title": "Lunch",
  "category": "Food",
  "amount": 2800,
  "date": "2026-12-06"
}
```

| Field | Rules |
| --- | --- |
| `title` | Text, up to 120 characters |
| `category` | `Food`, `Transport`, `Accommodation`, `Activities` or `Other` |
| `amount` | Number greater than zero, in LKR |
| `date` | Date as `YYYY-MM-DD` |

| Status | Meaning |
| --- | --- |
| 200 / 201 / 204 | Success / expense created / expense deleted |
| 400 | Invalid id or field values |
| 404 | Trip not found when adding, or expense not found when updating or deleting |

### Budget summary API

`GET /trips/:tripId/summary` returns the totals. `remaining` is negative when the trip is over budget.

```json
{ "data": { "budget": 45000, "totalSpent": 2800, "remaining": 42200 } }
```

`GET /trips/:tripId/category-summary` returns one total per used category, largest first. The list is empty when there are no expenses.

```json
{ "data": { "categories": [{ "category": "Food", "total": 2800 }] } }
```

Both return `400` for an invalid trip id and `404` when the trip does not exist.

## Build and deployment

Run `npm run build` inside `frontend` to generate the production files in `frontend/dist`.

- **Backend hosting:** use `backend` as the project root, install with `npm ci`, and start with `npm start`. Set `MONGODB_URI` and `CLIENT_URL` to the database URI and exact hosted frontend origin, without a trailing slash. The backend uses the hosting service's `PORT` when supplied. The database must allow connections from the hosting service (Network Access in MongoDB Atlas).
- **Frontend hosting:** use `frontend` as the project root, install with `npm ci`, build with `npm run build`, and publish `dist`. Set `VITE_API_URL` to the hosted backend URL ending in `/api` before building.

Keep `.env` files and credentials out of version control. Frontend `VITE_` variables are public and must not contain secrets. Commit both package lockfiles to keep dependency installations consistent.
