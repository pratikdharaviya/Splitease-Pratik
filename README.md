# SplitEasy

A minimal, production-style shared expense ledger built with the **MERN stack + TypeScript**. Designed for roommates, hostel mess bills, flat rent, and group trips—with integer minor-unit math, real-time balances, greedy settlement optimization, two-step payment verification, and instant UPI QR settlement.

## Key Features

- **Exact Financial Math (`shared/`):** All money is stored and computed in **integer minor units (paise/cents)** to avoid floating-point rounding drift. Supports all 4 split methods: **Equal**, **Exact**, **Percentage** (basis points + largest-remainder), and **Weighted Shares** (ratios like `2:1:1`).
- **Greedy Settlement Optimizer + Proof View:** Minimizes the number of repayments across a group and lets you toggle **Optimized vs. Direct** transfers side by side.
- **Two-Step Settlement Verification:** Payers can either record a confirmed payment or **Report payment** with an optional UTR/reference number. The recipient gets notified to **Confirm receipt** (updating balances) or **Cancel**.
- **Pay via UPI QR & Deep Link:** Save a UPI ID in Settings; any INR settlement generates a client-side `upi://pay` QR code and mobile deep link—no external payment API keys required.
- **Friends Directory (`/friends`):** Cross-group balance overview showing everyone you share a ledger with and the exact breakdown by group.
- **Analytics (`/analytics`):** 6-month spending trend, category breakdown, contributor leaderboard, and spend-by-group ranking.
- **Global Activity Feed (`/activity`) & Notifications (`/notifications`):** Full audit trail with filters, payment reminders (**Remind** button), unread inbox badges, and per-expense **Discussion Comments**.
- **Monthly Group Budgets & Archiving:** Track monthly spending against a target budget and archive finished trips cleanly without deleting history.
- **Trash / Undo Soft-Delete:** Deleting an expense moves it to **Trash** so it can be restored in one click (or deleted forever).
- **Recurring Bills & Quick Add (`Ctrl+K`):** Schedule monthly/weekly/yearly bills with one-click posting, plus a local natural-language Quick Add parser and quick-pick templates.
- **Interactive Split Sandbox (`/calculator`):** Public calculator to test equal or weighted share splits and watch the greedy optimizer work in real time before signing up.
- **Shareable Read-Only Statement (`/share/:token`) & CSV Export:** Printable public summary (emails, UPI IDs, and invite codes are never exposed) and Excel-safe CSV downloads.
- **Security & Matte Light/Dark Theme:** JWT auth, `bcryptjs` hashing, password change endpoint, rate-limited auth routes, Zod validation, Helmet headers, and a clean light/dark ledger theme toggle.

## Tech Stack

- **Frontend (`client/`):** React 19, Vite 8, TypeScript, Tailwind CSS 4, React Router 7, Axios, Lucide React, `qrcode`
- **Backend (`server/`):** Node.js, Express 5, TypeScript, Mongoose 9, Zod 4, `jsonwebtoken`, `bcryptjs`
- **Database:** MongoDB (MongoDB Atlas free tier or local MongoDB)
- **Shared (`shared/`):** Shared TypeScript types, integer money math, split calculator, greedy optimizer, natural-language parser, and unit tests

## Prerequisites

- **Node.js** v20 or newer (recommended: v22 LTS)
- **MongoDB** — either a free [MongoDB Atlas](https://www.mongodb.com/atlas) URI or local MongoDB

## Getting Started (Clone to Run)

1. **Clone and install dependencies** (single root install via npm workspaces):

   ```bash
   git clone <your-repo-url>
   cd <repo-folder>
   npm install
   ```

2. **Configure environment variables:**

   - **macOS / Linux / Git Bash:**
     ```bash
     cp server/.env.example server/.env
     ```
   - **Windows PowerShell:**
     ```powershell
     Copy-Item server\.env.example server\.env
     ```

   Open `server/.env` and set `MONGO_URI` (Atlas or local) and replace `JWT_SECRET` with a random string.

3. **(Optional) Load fictional demo data:**

   ```bash
   npm run seed
   ```

   Creates 4 fictional demo accounts (with placeholder UPI IDs), 2 groups (**Flat 4B — Rent & Bills** and **Hill Station Weekend**), expenses across equal/exact/percentage/shares splits, comments, a pending payment report, unread notifications, recurring bills, and a confirmed settlement. Safe to run more than once.

   - **Demo email:** `alex@spliteasy.demo`
   - **Demo password:** `DemoPass123!`

4. **Start the app:**

   ```bash
   npm run dev
   ```

   - Landing page (guests): `http://localhost:5173/` (also always accessible at `/welcome`)
   - Interactive split sandbox (no login required): `http://localhost:5173/calculator`
   - Backend API health check: `http://localhost:5000/api/health`

   The Vite dev server proxies `/api` to the backend automatically, so local development works without CORS errors.

## Available Scripts

| Command             | Description                                                                  |
| :------------------ | :--------------------------------------------------------------------------- |
| `npm run dev`       | Builds `shared`, then runs `shared` (watch), `server`, and `client` together |
| `npm run build`     | Builds `shared`, `server`, and `client` for production                       |
| `npm start`         | Runs the compiled backend (`server/dist/server.js`)                          |
| `npm run seed`      | Seeds idempotent fictional demo data                                         |
| `npm test`          | Runs unit tests for money math, splits, balances, optimizer, and parser      |
| `npm run typecheck` | Type-checks all three workspaces                                             |
| `npm run lint`      | Runs ESLint across the repository                                            |
| `npm run format`    | Formats files with Prettier                                                  |

## Folder Structure

```text
<repo-folder>/
├── client/                     # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── app/                # Router, AuthContext, ThemeContext
│   │   ├── components/
│   │   │   ├── layout/         # AppShell sidebar/drawer & BrandMark
│   │   │   └── ui/             # Button, Input, Modal, Badge, Toast
│   │   ├── features/
│   │   │   ├── auth/           # Login & Register
│   │   │   ├── overview/       # Dashboard summary & pending confirmations
│   │   │   ├── groups/         # Active/Archived groups & GroupDetail (6 tabs)
│   │   │   ├── friends/        # Cross-group balances per friend
│   │   │   ├── analytics/      # Monthly trend, categories & leaderboard
│   │   │   ├── activity/       # Global filterable audit trail
│   │   │   ├── notifications/  # Inbox & read-state management
│   │   │   ├── calculator/     # Public interactive split sandbox
│   │   │   ├── expenses/       # Add/Edit (4 split modes), Quick Add, Comments
│   │   │   ├── settlements/    # Record/Report payment & UPI QR modal
│   │   │   ├── recurring/      # Recurring bill scheduler modal
│   │   │   ├── public/         # Read-only printable /share/:token view
│   │   │   └── settings/       # Profile, UPI ID, Password, Theme & status
│   │   ├── lib/                # Typed Axios API client & format helpers
│   │   └── styles/             # Tailwind v4 tokens (light & dark themes)
│   └── vite.config.ts
├── server/                     # Node + Express 5 + TypeScript backend
│   └── src/
│       ├── config/             # Zod-validated env & MongoDB connection
│       ├── models/             # User, Group, Expense, ExpenseComment, Settlement, RecurringRule, ActivityLog, Notification
│       ├── modules/            # auth, dashboard, friends, analytics, activity, notifications, groups, expenses, settlements, recurring, public
│       ├── middleware/         # JWT auth, Zod validator, error/404 handlers
│       ├── scripts/            # Idempotent fictional demo seed script
│       ├── utils/              # AppError, JWT, ObjectId & invite helpers
│       ├── app.ts              # Express app definition
│       └── server.ts           # DB connect & HTTP server startup
└── shared/                     # Shared TS types, pure math & unit tests
    ├── src/
    │   ├── types/              # API contracts & domain DTOs
    │   └── math/               # Money, splits (incl. shares), balances, optimizer, quick parser
    └── tests/                  # Node built-in test suite
```

- **Environment Files:**
  - Real `.env` files are gitignored and must never be committed.
  - `server/.env.example` documents all backend variables (`NODE_ENV`, `PORT`, `MONGO_URI`, `CLIENT_URL`, `JWT_SECRET`, `DEMO_MODE`, `DEMO_ACCOUNT_EMAIL`, `DEMO_MAX_GROUPS`, `DEMO_MAX_EXPENSES_PER_GROUP`, `CONTACT_EMAIL`, `CONTACT_URL`).
  - `client/.env.example` documents optional `VITE_API_URL` (leave blank locally; set only when hosting frontend and backend on different domains).

## Production Demo / Preview Mode (Server-Enforced)

To publish a limited sales/portfolio preview without giving away full unrestricted production access, set these in your deployed backend environment (`server/.env` or host env vars):

```env
DEMO_MODE=true
DEMO_ACCOUNT_EMAIL=alex@spliteasy.demo
DEMO_MAX_GROUPS=2
DEMO_MAX_EXPENSES_PER_GROUP=10
CONTACT_EMAIL=hello@yourdomain.com
CONTACT_URL=https://yourdomain.com/contact
```

When `DEMO_MODE=true` (or when signed into a seeded account flagged with `isDemo: true`), the Express backend enforces HTTP `403` limits on:

- Creating more than `DEMO_MAX_GROUPS` groups or `DEMO_MAX_EXPENSES_PER_GROUP` expenses per group
- CSV ledger exports, public read-only statement sharing, recurring bill creation/posting, invite-code resets, password changes, permanent deletion, and deleting groups

The UI dynamically reads `GET /api/config` and displays a subtle preview banner plus a **"Contact for full version"** modal using your configured `CONTACT_EMAIL` / `CONTACT_URL`. Set `DEMO_MODE=false` for unrestricted customer deployments.
