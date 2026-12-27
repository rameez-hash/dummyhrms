# Dummy HRMS

Static demo copy of the HRMS app. It does **not** connect to a database and does **not** use production data.

Employee records, attendance, leave, payroll, and holidays are loaded from `data/dummy-us.json` (200 US employees + 1 admin).

## Run

```bash
npm install
npx prisma generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Demo logins

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@dummyhrms.com | admin123 |
| HR | Use the HR manager email from the Employees list | admin123 |

All dummy accounts use password `admin123`.

## Notes

- Original BMDHRMS repository is unchanged.
- No `.env` database credentials are required for this dummy app.
- Data lives in memory for the running process. Restarting the server reloads the static JSON.
