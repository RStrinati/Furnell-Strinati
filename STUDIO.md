# F/S Studio rollout

The public GitHub Pages site stays at the repository root. Legacy studio pages redirect to the protected workers.dev root without forwarding query strings. Keep this branch separate from main until the Worker is connected and verified. The source repository is not a secret store.

1. With Node 24, run `node build.mjs` and `node --test test/studio.test.mjs`. The build extracts the existing pricing and nesting logic from _engines and assembles the private assets in dist.
2. Sign into Wrangler 4. Check the account, current production version and bindings, Access AUD and issuer, and confirm GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET exist. Preserve existing secrets. Require Access on every path including the callback, except client quotation links: add a second Access application for the same hostname with path `/q/` and a single **Bypass** policy (include Everyone). The Worker serves only `/q/<64-hex token>` and its `/pdf`, `/image` and `/accept` under it; any other path still needs a founder sign-in. Confirm the existing deployment has no conflicting migrations or other routes before deploying.
3. Run wrangler deploy --dry-run then wrangler deploy. The SQLite Durable Object serialises writes and encrypts the refresh token using a key derived from the OAuth secret. Reconnect after secret rotation. No service account key is used.
4. Sign into Access as the designated Google owner and choose Connect Google. Enable Sheets, Calendar and Drive APIs. Authorise offline access. The app reads fixed workbooks, creates private Drive files with drive.file and never overwrites the master. No guests or external sending. Draft PDFs are also available through authenticated Studio routes.
5. Verify K-0001 against the existing appointment and draft. Do not book another event or issue the test quote. Confirm the second founder can open the same design. Verify anonymous and non-founder denial before switching the public legacy links.
6. The current hourly reconciliation remains the sole registration writer. After a controlled handover, pause it, confirm no run is active and only then change REGISTER_FORMS to on and redeploy. Keep GST_REGISTERED false until registration is confirmed. The media unit uses the provisional Quick Quote basis and cannot be issued until detailed costing is verified.
7. For rollback restore the previous Worker version, keep a single registration writer and retain existing project records. Workflow records in 'Studio Projects' column F are ignored by older versions. Check that no project shows "Google Sheets copy is behind" before rolling back: older versions read the sheets, so they see only what the mirror has written.

## Custom jobs (estimate)

For one-off design and install work. Choose **Custom** as the product in the brief, then build the estimate in Design:

- **Sections**, such as a room or a piece. Each line is either a **price-list item** (any Prices row: sheets, timber, hardware, `DESIGN`/`SHOP`/`INSTALL` hours, `DELIVERY`, `FINISH`...) with a quantity, or an **allowance** (a trade, hire, parking, anything not in Prices) with a cost and markup %. A new estimate starts with design, workshop, finish, delivery and install lines from Studio Rates.
- **Optional lines** are priced with contingency and margin but left out of the total. The quotation lists them as options; to include one, untick Optional and prepare a new revision.
- One overhead per job. Contingency and margin apply to the whole estimate. The quotation shows each section's price (overhead shared in proportion to cost) and the options.
- **Timber lines** are for battens, framing and other off-the-shelf lengths. Choose the timber and list the pieces (name, length in mm, number). Studio packs them into as few stock lengths as it can, longest first, allowing 4 mm per saw cut and 20 mm per length to square the ends, and prices the lengths to buy. Under the line it shows what to buy and the offcut. In Prices, give each timber a row with its stock **Length** (mm) and the unit `length` (price per length) or `m` (price per metre). Sell lengths as separate rows, such as `PINE4219-54` and `PINE4219-24`, and pick the one that suits the cuts.
- **Saw list** (workshop pack): for each timber line, the lengths to buy and the cuts to take from each, with a tick box per length.
- **Supplier order** (workshop pack): the materials and hardware on the quotation's standard lines, grouped by the Supplier column in Prices, with the supplier's code (SKU), quantity (timber in stock lengths) and Studio's cost. Labour, delivery, overhead, allowances and options the client did not take are left out; add approved variations by hand. Both are marked pre-release until the job is released.
- **CNC parts** are optional: a cut list (and DXF) adds a CNC panels section with the sheets and cutting. Without a cut list the job has no CNC file or parts CSV; the install guide lists the scope by section.
- Custom designs saved before estimates are converted when next opened or saved: labour hours, delivery, finish, items and the extra allowance become lines, at the same price.

### Templates

**Templates** (top of the estimate) replace the estimate's sections with a saved set. Starters: flat-pack kitchen install (IKEA), entertainment wall, under-stair storage. Lines at 0 are placeholders to fill in per job. **Save as template** keeps the current sections for every job; saving under an existing name replaces it.

The flat-pack starter prices assembly and installation per unit. Add these rows to Prices (unit `each`, or `m` for benchtop) at your installed rate, or the template leaves them out and lists them: `KIT_BASE`, `KIT_WALL`, `KIT_TALL`, `KIT_DRAWER` (drawer fronts and runners), `KIT_PANEL` (cover panels, fillers, kickboards), `KIT_BENCH_M` (benchtop fitting per metre), `KIT_APPLIANCE`.

### SketchUp jobs

Design in SketchUp; Studio prices it, shows it to the client in 3D and makes the workshop files.

1. **Install the extension once.** Download it from the estimate page (**From SketchUp** > Download the SketchUp extension) and in SketchUp choose Extensions > Extension Manager > Install Extension.
2. **Model to these rules** (also under Extensions > F/S Studio > Modelling rules):
   - Every part is a group or component. Its size is its own geometry: the longest side is the length (grain), the shortest the thickness.
   - Name each **material as its Prices code**: `PLY18` for CNC sheet parts, `PINE4219` for timber cut from stock lengths. Parts with any other material, or none, are CNC sheet parts priced by thickness (PLY<t>).
   - Hardware is a component named `HW <CODE> ...`, such as `HW RUNNER 500`. It is counted, not measured.
   - Hidden objects and hidden tags are left out. Keep a template .skp with these materials and your standard components (carcasses, shelf modules, battens) and start each job from it.
3. **Export:** Extensions > F/S Studio > Export for Studio saves `<name>-studio.json` (parts, timber, hardware) and `<name>.glb` (the 3D model) side by side. Make the drawings in LayOut and export a PDF.
4. **In Studio**, on the estimate page under **From SketchUp**: choose the JSON as the cut list, the GLB as the 3D model and the PDF as the drawings. Sheet parts become the CNC cut list; timber and hardware go in a **From SketchUp** section, replaced on each import. Codes not in Prices are listed and left out. Then add labour, allowances and trades, or start from a template first.

The client's quotation page shows the 3D model (drag to turn, pinch to zoom) and links the drawings. The workshop pack links the drawings. 3D models and drawings can be up to 25 MB each, are stored once in Studio, and are frozen with each revision like the DXF. An OpenCutList CSV still works in place of the JSON: name its materials the same way.

### Variations

After acceptance the brief, design and quotation stay locked. Changes go in section 06 as **variations**: a description and lines (items or allowances; a negative quantity or cost is a credit), priced with the accepted quotation's contingency and margin and the current price list, with no second overhead. Each has a PDF for the client to sign (`/api/variation/K-xxxx/K-xxxx-Vn`). Record the approval with a note of how the client agreed, or withdraw it. Approved variations are added to the balance invoice; once the balance has been issued, an approved variation gets its own invoice (a credit if negative). Installed and Complete are blocked while a variation awaits a decision.

### Client quotation link

Each revision can have a link for the client: open the project, then **Make client link** next to the revision and send the link yourself (Studio sends nothing). Only an issued revision can be shared, and only the newest one; on the test project drafts can be shared too, marked as a test.

- The page shows the quoted design (F/S 02: drawn from the frozen layout, open, closed and the worktop plan; custom: the image attached under **Design image for the client**, such as a SketchUp or Enscape render), what is included by section, the options as tick boxes with a live total, the validity date and the PDF. It never shows costs, hours, contingency or margin.
- The client accepts with their name and a tick box, once. Studio shows the response by the revision. It does not record the acceptance: check it, then record it in Delivery. If they chose options, use **Include chosen options in the estimate** (custom jobs, while the estimate is unchanged since that revision), then prepare and issue a new revision and record the acceptance against it.
- The link stops working when you choose **Turn off link**, when a newer revision is issued, or (for accepting) when the quotation expires.
- Design images: JPG, PNG or WebP up to 1.4 MB, stored once in Studio like the DXF.

### Cut list and DXF

- **Cut list CSV**: one heading row, then one row per part, in millimetres. Studio finds the columns by name (Name, Count/Qty, Length, Width, Thickness, Material) and shows which it used. Commas, semicolons or tabs; "mm" suffixes and decimal commas are fine; inches, cm or m are refused. Length is taken as the grain direction. OpenCutList: prefer the final Length over Cutting length, so the CNC cuts finished sizes.
- **DXF** (optional, ASCII, up to 1.9 MB): stored once in Studio by its SHA-256, so a frozen quotation always points at the exact file it was priced with. Before release, the CNC download adds a visible "RFQ ONLY - DO NOT CUT" note; after release it is the file exactly as uploaded. Without a DXF the CNC file is Studio's nested sheet layout of the cut list.
- **Pricing**: Studio nests the parts on the sheet size given and prices sheets by thickness from `PLY<t>` rows (PLY18, PLY12, PLY06; a 25 mm part needs a PLY25 row) plus one CUT. Quick Quote for a custom job is the whole estimate.
- The quotation, acceptance, invoices, release and workshop pack (CNC file, parts CSV, assembly and install guide) work as for F/S 02. Release checks that the sections, cut list, DXF and allowances are unchanged since acceptance.

## Where records live

- **Studio's own database** (the Durable Object's SQLite) holds the records Studio writes: project brief, design, version and workflow, plus every quotation revision with its frozen snapshot. There is no 48 KB cell limit, no dependence on sheet row positions, and saving does not depend on Google being available.
- **Google Sheets** still holds the registers people and forms write to: Jobs (including Stage), Consultations, Schedule, Form Responses, Studio Rates and Prices. Studio reads these on every request.
- **'Studio Projects' and 'Quotes' are now a read-only mirror.** They keep the same columns and are rewritten after every save. Edits made there are not read back. If Google is down, the save still succeeds and the mirror catches up on the next open or save of that job; the project shows a notice until then. Cells over 49,000 characters show "Too large for Sheets. Stored in Studio." If someone changes their headings, Studio keeps working and stops mirroring until the headings are restored.
- **Moving over:** each job's existing rows are copied from the sheets into Studio the first time it is opened after this version is deployed. Nothing needs to be run by hand.
- **3D view:** the call sheet and Design show the desk in real 3D (three.js 0.187, MIT, vendored in `private/vendor`, served from the Worker). Drag to turn, scroll to zoom, double-click to reset. Rust dots resize the left bay, printer bay, centre box height, side-bay drop and worktop depth; a value is only accepted if the layout still builds. Without WebGL the flat drawing is shown instead.
- **Shared brief rules:** `private/rules.js` holds the brief limits and checks. The server and the call sheet both import it.

## F/S 02 job workflow

One record per job, in eight stages shared with the Jobs sheet: Enquiry → Consultation → Quoting → Quote sent → Deposit & measure → In production → Installed → Closed. Each stage is one thing the job waits for. Older stage names are read as their new stage (Design brief and Design → Quoting, Formal quotation → Quote sent, Accepted → Deposit & measure, Released, Fabrication and Ready to install → In production, Complete → Closed).

The project page shows the stage tracker and one **next step**: who it waits on, what's holding it (each gate with its own button, such as Record payment) and the button that moves it on. Money, files and activity sit beside it. The job list is grouped by who each job waits on and shows the Jobs sheet's next action and due date. Booking is in a dialog; the brief form is under "All brief fields".

- **Pricing.** Quick Quote and Design both price from the Prices sheet, using the same sheet layout. Labour hours, contingency and margin come from Studio Rates (`design`, `shop` + 1 hour per drawer, `install`, `risk`, `margin`). LED is charged only when the brief asks for it. The old `boards`, `cut`, `kit` and `runner` rates now apply only to the media unit.
- **Hardware, item by item.** Once Prices has the rows, the desk's bought hardware is priced piece by piece, the same pieces the SketchUp extension's 1:1 detail draws: a stainless piano hinge (`PIANO` for worktops up to 1200 mm, `PIANO1800` above), two locking stays (`STAY`), two magnetic catches (`CATCH`), the F/S hang rail (`RAIL`, one 1220 mm cleat pair per 1220 mm of each box) and a fixing kit per box (`FIXKIT`), four connector bolts where boxes meet (`CONNECT`), and with LED the profile, strip, driver and door sensor (`LEDCH`, `LEDSTRIP`, `DRIVER`, `SENSOR`). Without the hinge, stay and catch rows the old `FOLD` allowance is used; without the four LED rows, `LIGHT`.
- **Add-ons** (Design > Add-ons): monitor mounts (0–2, `MONMOUNT`) and a worktop lock (0 or 1, `LOCK`), each with 0.5 workshop hours. A design with neither stores neither, so designs and quotations saved before add-ons still match.
- **How firm each cost is.** Every cost line carries the Prices row's standing: *supplier confirmed* (Status `VERIFIED` with supplier, SKU, date and cost basis), *web price* (Status starting `WEB PRICE`, with supplier, SKU and date) or *estimate* (anything else). The project page, Quick Quote, Design and Review quotation say how many costs are estimates and name them, and list every line with its standing. Issuing still needs every row supplier confirmed and `approved` in Studio Rates.
- **Project page price.** With a saved F/S 02 design, the project page shows that design priced from today's Prices sheet (what a new revision would cost), with the Quick Quote for the brief beside it when the two differ. Accepted and issued revisions keep the price they were frozen with.
- **Layout.** Chosen on the call sheet (or the brief form): Full (shelving, desk, printer bay), Desk + shelving (left), Desk + drawers & printer (right), or Desk only. A bay that is left out is 0 mm wide and has no parts, so the price, 3D view, nested DXF, parts CSV and install guide all drop it. Shelves need the left bay; drawers and paper dividers need the printer bay (the call sheet sets them to 0 and hides them). Overall width: Full 1600–2800, one side bay 1000–2800 (desk about two thirds, up to 1180, the bay the rest, up to 1100), Desk only 700–2300. The desk-only layout keeps the centre box with the monitor header shelf. Briefs and designs saved before layouts are Full. Changing the layout changes the brief, so the design is rebuilt from it.
- **Worktop shape.** Front corner radius (0–150 mm), a cable notch centred on the hinge edge (80–600 mm wide, 30 mm deep) and 0–3 cable grommet holes (35–80 mm, centred 40 mm + radius from the hinge edge). Set them on the call sheet or in Design. The engine checks they fit and don't overlap. The nested DXF cuts the outline with LINE/ARC on `CUT_OUTSIDE_18MM` and the holes as CIRCLE on `CUT_INSIDE_18MM` (cut the holes first). The parts CSV and install guide describe the profile. Each feature (corners, notch, each grommet) is priced from a `SHAPE` row in Prices (unit `each`). Until that row exists it uses a sample $30 and flags the quote as sample pricing.
- **Brief.** New briefs start from the standard F/S 02. The limits for the brief come from the engine's field table: width 1600–2800, box height 700–2300, side depth 180–750, worktop 650–800 mm, up to 6 drawers.
- **Geometry.** Wall-mounted, as built. The centre box underside sits at worktop height − 36 mm (centre bottom panel + flap). Its height (`centreH`, default 720, at least flap + 120) covers the flap and monitor zone, so the closed flap reaches the header shelf. The side bays (brief "Side bay height") hang `drop` mm below the centre box (default: tops aligned, at least 100 mm off the floor), which puts the drawers and printer at or below desk level. Both can be edited in Design. Sheet stock keys are `sheetL`/`sheetW`. Designs saved before these changes are migrated when read; they keep three equal boxes on one line.
- **3D preview.** It shows the right, front and top faces, with parts sorted exactly front to back. A test checks the draw order for every pair of parts, open and closed.
- **Issue.** A quotation can be issued on the call sheet sizes. Until "Sizes checked on site" is ticked in the brief, the quotation PDF and client page say the sizes are subject to a site measure before manufacture.
- **Acceptance.** Record acceptance of the latest issued revision. This creates the deposit invoice (`K-0001-I1`). From then on the brief, design and quotation are locked.
- **Site measure** is the step after acceptance: record it with the measured sizes in the note. Jobs released before this step existed count it as done.
- **Release for manufacture** needs: the site measure recorded, the deposit recorded as paid, the design unchanged since acceptance, and verified supplier rates. Until release, the workshop pack is marked RFQ only.
- **Workshop pack** (Files on the project page, and `/api/cnc|parts|guide/K-xxxx/K-xxxx-Rn`): nested DXF per sheet (layers `SHEET_<t>MM`, `CUT_OUTSIDE_<t>MM`, `LABEL`), the part schedule CSV, and a printable assembly and installation guide with the wall-fixing heights and a sign-off sheet. All of it is regenerated from the frozen revision. The DXF has outside cuts only: no drilling or joinery operations are defined yet.
- **Installed** creates the balance invoice. **Complete** needs every invoice recorded as paid.
- **Test projects** (K-0001) can rehearse the whole flow from a draft quotation. Their invoices are marked TEST INVOICE and they never change the Jobs stage.

Optional Studio Rates rows (FS_RATE / VALUE): `deposit` (fraction, default 0.1), `validity` (days, default 30), `payment_days` (default 7), `business`, `abn`, `bank_name`, `bank_bsb`, `bank_account`. Invoices print the bank details only when `bank_account` is set. Nothing is emailed.
