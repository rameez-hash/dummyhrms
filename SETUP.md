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
| Admin | admin@dummyhrms.com | admin123 |

HR and employee emails are listed on the Employees page after login. Password for every dummy account is `admin123`.

## Dummy data

`data/dummy-us.json` contains:

- 200 US employees
- 1 admin
- Departments, shifts, salaries, leave balances, sample attendance, November 2026 payroll, and US holidays

To regenerate the static file:

```bash
node scripts/generate-dummy-us-data.mjs
```
