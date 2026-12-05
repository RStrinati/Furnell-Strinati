# F/S Studio rollout

The public GitHub Pages site stays at the repository root. Legacy studio pages redirect to the protected workers.dev root without forwarding query strings. Keep this branch separate from main until the Worker is connected and verified. The source repository is not a secret store.

1. With Node 24, run `node build.mjs` and `node --test test/studio.test.mjs`. The build extracts the existing pricing and nesting logic from _engines and assembles the private assets in dist.
2. Sign into Wrangler 4. Check the account, current production version and bindings, Access AUD and issuer, and confirm GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET exist. Preserve existing secrets. Require Access on every path including the callback. Confirm the existing deployment has no conflicting migrations or other routes before deploying.
3. Run wrangler deploy --dry-run then wrangler deploy. The SQLite Durable Object serialises writes and encrypts the refresh token using a key derived from the OAuth secret. Reconnect after secret rotation. No service account key is used.
4. Sign into Access as the designated Google owner and choose Connect Google. Enable Sheets, Calendar and Drive APIs. Authorise offline access. The app reads fixed workbooks, creates private Drive files with drive.file and never overwrites the master. No guests or external sending. Draft PDFs are also available through authenticated Studio routes.
5. Verify K-0001 against the existing appointment and draft. Do not book another event or issue the test quote. Confirm the second founder can open the same design. Verify anonymous and non-founder denial before switching the public legacy links.
6. The current hourly reconciliation remains the sole registration writer. After a controlled handover, pause it, confirm no run is active and only then change REGISTER_FORMS to on and redeploy. Keep GST_REGISTERED false until registration is confirmed. The media unit uses the provisional Quick Quote basis and cannot be issued until detailed costing is verified.
7. For rollback restore the previous Worker version, keep a single registration writer and retain existing project records.
