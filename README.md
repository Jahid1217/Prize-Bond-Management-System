# Prize Bond Manager

Prize Bond Manager is a shared registry for seven-digit prize bonds. It uses Next.js App Router, TypeScript, Tailwind CSS, Supabase PostgreSQL, and SheetJS. Signed-in users can add, import, browse, search, and export records.

## Local setup

1. Install Node.js 22 LTS or newer and npm.
2. Run `npm ci`. The lockfile pins SheetJS to its official CDN tarball.
3. Use your local `.env` or copy `.env.local.example` to `.env.local`. Set the database connection values.

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | The project's server-only Supabase secret key (`sb_secret_…`) or legacy service-role key |

4. In the Supabase SQL Editor, run each file in `supabase/migrations` in numeric order (001, 002, 003). The migrations are safe to re-run, so you can apply all three on a new or partially set-up database.
5. Run `npm run dev` and open `http://localhost:3000/register`. Create a username and password to open the dashboard. After signing out, use the same credentials at `/login`.

## Run on Vercel

1. Import the source repository as a Next.js project and choose Node.js 22.x or newer.
2. Configure the two database environment variables for the deployment.
3. Apply the database migrations and deploy. Run the verification checklist below.

## Accounts and sessions

Registration uses a case-insensitive username and a password. Accounts live in PostgreSQL. The app stores salted scrypt password hashes and uses an HTTP-only session cookie. Sessions expire after 30 days, and logout revokes the current session. Login and registration attempts are limited in the database.

The migration keeps existing prize bond records and import history. Accounts from the previous Supabase Auth setup need to register a username and password. All signed-in users share the same prize bond data. Public database roles have no access to the account or session tables. The Supabase publishable key and email settings are unnecessary for this login flow.

If login reports a database configuration error, get the secret key from **Supabase → Settings → API Keys** and set it as `SUPABASE_SERVICE_ROLE_KEY`. Restart the app after changing the environment. Apply migration 003 if the login tables are unavailable.

## Import and search

The importer uses row 1 as the header and the first worksheet in each workbook. It supports `.xlsx`, `.xls` and comma-delimited UTF-8 CSV, up to 4 MiB, 2,000 data rows and 100 columns per file. The following sample also works as a CSV fixture.

```csv
Alphabet,Number
AB,2004791
CD,2004791
,2004791
,০২৮৪৭৪৯
AB,2004791
,12345
```

Excel numbers with leading zeros should be stored as text. A numeric cell already displayed with a seven-digit zero-padded format is also accepted. Missing digits in an unformatted cell are reported as invalid. The preview shows physical worksheet rows and reasons for rejected values. The confirmation skips duplicates and reports how many rows were added. If confirmation fails to return a response, retry from the same preview to retrieve the original outcome.

Search accepts up to 50 comma-, space-, or newline-separated entries, each with an optional two-letter prefix. It searches the seven digits and returns every stored alphabet for each matching number. The results can be exported individually or as a workbook with a summary and three result sheets. The Records page uses cursor pagination with 25 records per page.

## Verification checklist

Run `npm run lint`, `npm run typecheck`, and `npm run build` after installing dependencies.

1. Register a new username and verify that the dashboard opens. Try registering the same username with different capitalization and check that the duplicate is rejected. Sign out, test a wrong password, then sign back in with the correct password.
2. Reload the dashboard to verify that the session persists. Sign out and verify that the dashboard redirects to login and a protected API GET returns HTTP 401.
3. In an empty test database, preview the CSV above. Confirm four rows are added, one is skipped as a duplicate and one is invalid. Repeat the import using an Excel workbook with the same values to check existing-duplicate detection. Add `AB 0284749` manually, then submit it again and verify the duplicate warning.
4. Search for `XY 2004791, ০২৮৪৭৪৯, 7777777, 12345`. Confirm the three records for `2004791` and the two for `0284749` are matched, `7777777` is not found, and `12345` is invalid. Check each export and verify `0284749` is stored as text.
5. Add enough records to cross 25 results. Use Next and Previous, verify each record appears once while the dataset is unchanged, and try a malformed cursor on `/api/bonds` to verify HTTP 400. In a disposable environment, simulate a backend failure and verify the UI shows an error with a retry path.

References: [SheetJS package installation](https://docs.sheetjs.com/docs/getting-started/installation/frameworks/) · [Vercel function limits](https://vercel.com/docs/functions/limitations)
