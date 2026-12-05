# F/S Studio rollout

The public GitHub Pages site stays at the repository root. Legacy studio pages redirect to the protected workers.dev root without forwarding query strings. Keep this branch separate from main until the Worker is connected and verified. The source repository is not a secret store.

1. With Node 24, run `node build.mjs` and `node --test test/studio.test.mjs`. The build extracts the existing pricing and nesting logic from _engines and assembles the private assets in dist.
2. Sign into Wrangler 4. Check the account, current production version and bindings, Access AUD and issuer, and confirm GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET exist. Preserve existing secrets. Require Access on every path including the callback. Confirm the existing deployment has no conflicting migrations or other routes before deploying.
3. Run wrangler deploy --dry-run then wrangler deploy. The SQLite Durable Object serialises writes and encrypts the refresh token using a key derived from the OAuth secret. Reconnect after secret rotation. No service account key is used.
4. Sign into Access as the designated Google owner and choose Connect Google. Enable Sheets, Calendar and Drive APIs. Authorise offline access. The app reads fixed workbooks, creates private Drive files with drive.file and never overwrites the master. No guests or external sending. Draft PDFs are also available through authenticated Studio routes.
5. Verify K-0001 against the existing appointment and draft. Do not book another event or issue the test quote. Confirm the second founder can open the same design. Verify anonymous and non-founder denial before switching the public legacy links.
6. The current hourly reconciliation remains the sole registration writer. After a controlled handover, pause it, confirm no run is active and only then change REGISTER_FORMS to on and redeploy. Keep GST_REGISTERED false until registration is confirmed. The media unit uses the provisional Quick Quote basis and cannot be issued until detailed costing is verified.
7. For rollback restore the previous Worker version, keep a single registration writer and retain existing project records. Workflow records in 'Studio Projects' column F are ignored by older versions.

## F/S 02 job workflow

One record per job: Enquiry → Consultation → Design brief → Design → Formal quotation → Accepted → Released → Fabrication → Ready to install → Installed → Complete. Section 06 on each project shows the next step and why it is blocked.

- **Pricing.** Quick Quote and Design both price from the Prices sheet, using the same sheet layout. Labour hours, contingency and margin come from Studio Rates (`design`, `shop` + 1 hour per drawer, `install`, `risk`, `margin`). LED is charged only when the brief asks for it. The old `boards`, `cut`, `kit` and `runner` rates now apply only to the media unit.
- **Brief.** New briefs start from the standard F/S 02. The limits for the brief come from the engine's field table: width 1600–2800, box height 700–2300, side depth 180–750, worktop 650–800 mm, up to 6 drawers.
- **Geometry.** Wall-mounted, as built. The centre box underside sits at worktop height − 36 mm (centre bottom panel + flap). Its height (`centreH`, default 720, at least flap + 120) covers the flap and monitor zone, so the closed flap reaches the header shelf. The side bays (brief "Side bay height") hang `drop` mm below the centre box (default: tops aligned, at least 100 mm off the floor), which puts the drawers and printer at or below desk level. Both can be edited in Design. Sheet stock keys are `sheetL`/`sheetW`. Designs saved before these changes are migrated when read; they keep three equal boxes on one line.
- **3D preview.** It shows the right, front and top faces, with parts sorted exactly front to back. A test checks the draw order for every pair of parts, open and closed.
- **Acceptance.** Record acceptance of the latest issued revision. This creates the deposit invoice (`K-0001-I1`). From then on the brief, design and quotation are locked.
- **Release for manufacture** needs: the deposit recorded as paid, site dimensions verified, the design unchanged since acceptance, and verified supplier rates. Until release, the workshop pack is marked RFQ only.
- **Workshop pack** (Section 06, and `/api/cnc|parts|guide/K-xxxx/K-xxxx-Rn`): nested DXF per sheet (layers `SHEET_<t>MM`, `CUT_OUTSIDE_<t>MM`, `LABEL`), the part schedule CSV, and a printable assembly and installation guide with the wall-fixing heights and a sign-off sheet. All of it is regenerated from the frozen revision. The DXF has outside cuts only: no drilling or joinery operations are defined yet.
- **Installed** creates the balance invoice. **Complete** needs every invoice recorded as paid.
- **Test projects** (K-0001) can rehearse the whole flow from a draft quotation. Their invoices are marked TEST INVOICE and they never change the Jobs stage.

Optional Studio Rates rows (FS_RATE / VALUE): `deposit` (fraction, default 0.5), `validity` (days, default 30), `payment_days` (default 7), `business`, `abn`, `bank_name`, `bank_bsb`, `bank_account`. Invoices print the bank details only when `bank_account` is set. Nothing is emailed.
