# Prize Bond Manager

Prize Bond Manager is a shared registry for seven-digit prize bonds. It uses Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth and PostgreSQL, and SheetJS. Every signed-in user has the same dashboard and can add, import, browse, search and export records.

## Local setup

1. Install Node.js 22 LTS or newer and npm.
2. Run `npm install`. The SheetJS package is pinned to its official CDN tarball. This install creates a lockfile. Commit it when putting the project under version control, then use `npm ci` for subsequent installs.
3. Copy `.env.local.example` to `.env.local` and populate the following values from your Supabase project.

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable key or legacy anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key or legacy service-role key. Configure it only on the server. |

4. In the Supabase SQL Editor run `supabase/migrations/001_initial_schema.sql` followed by `supabase/migrations/002_operations.sql`. If the original starter's first migration is already applied, run the second migration to install the new operations.
5. In Supabase Authentication, enable email/password and allow new user signups. Keep email confirmation enabled and configure SMTP for the addresses you plan to serve. Set the Auth Site URL to `http://localhost:3000` for local testing or the deployed HTTPS origin for production.
6. In Authentication → Email Templates → Confirm signup, configure a token-hash link for the server-side confirmation route.

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}">Confirm email address</a>
   ```

7. Run `npm run dev` and open `http://localhost:3000`. Register an account and follow the confirmation link. Supabase manages session persistence and refresh. If you use a separate staging project, configure its own Auth Site URL and email settings.

## Run on Vercel

1. Push the extracted source to a Git repository and import it as a Next.js project on Vercel.
2. Choose Node.js 22.x or newer and configure all three Supabase environment variables for the intended deployment environment.
3. Apply both migrations to the target database and deploy. Update the Supabase Auth Site URL to the deployed HTTPS origin. For preview environments with separate URLs, use a separate Supabase Auth configuration if you need confirmation links to return to those previews.
4. Run the verification checklist below against the deployed URL. No separate backend server is required.

Registration is open to anyone allowed to sign up by your Supabase Auth configuration. Every registered account can access the shared dataset. Row Level Security and explicit grants block direct table access with public or authenticated API keys. The Next.js server verifies the user's identity before making privileged database calls.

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

1. Register using a new email, test a mismatched password confirmation, then repeat registration with the same email. Confirm the new account by email and sign in. Verify that login lands on the dashboard.
2. Reload the dashboard to verify session persistence. In a test Supabase project, cross the configured access-token expiry and verify that a protected API request still succeeds after refresh. Sign out and verify that the dashboard redirects and a protected API GET returns HTTP 401.
3. In an empty test database, preview the CSV above. Confirm four rows are added, one is skipped as a duplicate and one is invalid. Repeat the import using an Excel workbook with the same values to check existing-duplicate detection. Add `AB 0284749` manually, then submit it again and verify the duplicate warning.
4. Search for `XY 2004791, ০২৮৪৭৪৯, 7777777, 12345`. Confirm the three records for `2004791` and the two for `0284749` are matched, `7777777` is not found, and `12345` is invalid. Check each export and verify `0284749` is stored as text.
5. Add enough records to cross 25 results. Use Next and Previous, verify each record appears once while the dataset is unchanged, and try a malformed cursor on `/api/bonds` to verify HTTP 400. In a disposable environment, simulate a backend failure and verify the UI shows an error with a retry path.

References: [Supabase server-side authentication](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework&router=app) · [SheetJS package installation](https://docs.sheetjs.com/docs/getting-started/installation/frameworks/) · [Vercel function limits](https://vercel.com/docs/functions/limitations)
