# Dummy HRMS setup

This project runs on static dummy US data. There is no database to create or seed.

## Prerequisites

- Node.js 18+
- npm

## Start

```bash
npm install
npx prisma generate
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

## Default login

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@bmddgital.com | admin123 |
| User | roger@bmddgital.com | roger123 |

`admin@bmddigital.com` and `roger@bmddigital.com` also sign in with the same passwords.

Dummy email verification code: `123456` (fixed).

## Dummy data

`data/dummy-us.json` contains:

- 200 US employees
- 1 admin
- Departments, shifts, salaries, leave balances, a full 2026 year of attendance, leave, payroll, overtime, PF, tax records, and US holidays

To regenerate the static file:

```bash
node scripts/generate-dummy-us-data.mjs
```
