# Dummy HRMS

Static demo copy of the HRMS app. It does **not** connect to a database and does **not** use production data.

Employee records, a full 2026 year of attendance, leave, payroll, overtime, and holidays are loaded from `data/dummy-us.json` (200 US employees + 1 admin).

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
| Admin | admin@bmddgital.com | admin123 |
| User | roger@bmddgital.com | roger123 |

`admin@bmddigital.com` and `roger@bmddigital.com` also sign in with the same passwords.

After password, enter dummy verification code `123456`. This code stays the same.

## Notes

- Original BMDHRMS repository is unchanged.
- No `.env` database credentials are required for this dummy app.
- Data lives in memory for the running process. Restarting the server reloads the static JSON.
