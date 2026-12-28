# Public website: Foldaway Office handover

Branch `site/foldaway-office`, merged to `main` and published by GitHub Pages on 6 December 2026 at the owner's request.

## What changed

| Area | Before | Now |
|---|---|---|
| Homepage | "Made for the way you live" with general copy, an AI visualisation as the hero, CTA "See the installation" | Same headline, then a one-line explanation of the Foldaway Office. Primary CTA **Explore the Foldaway Office**, secondary Enquire. The hero is the real installation photo. Other services remain below. |
| Product page | None (one homepage section with three photos) | `foldaway-office.html`: photos with closed-photo and film slots, configurations with provisional guide prices, what's included (collapsed), provisional sizes, a pre-enquiry checklist (collapsed), price factors, seven steps and the enquiry. Cut back for phones on 6 Dec 2026; step descriptions hide below 650 px. The section diagram was taken off the page and saved as artwork in `marketing/` and in Drive under Marketing assets / Images. |
| Price | One FAQ line | "What affects the quote", by configuration, with no figures |
| Enquiry | Plain Google Form link | Choices (configuration, finish, approximate wall size, equipment) are saved in the browser and prefilled into the existing form's Comments box. A "what happens next" panel follows. Without JavaScript the plain form link still works. |
| Finishes | Palette not connected to anything | The palette choice carries into the enquiry. The physical-sample requirement is kept. |
| Process | Two paragraphs | Enquiry → consultation → brief → indicative quote → design → formal quotation → installation |
| Usability | Gallery without captions; nav crowded at 650–820 px | Captions; Home/End keys; collapsible menu below 820 px; labelled form; focus outlines visible on the dark section; reduced motion respected |
| Measurement | None | `product_view`, `finish_select` and `enquiry_start`, each sent once, with product choices only. They reach Plausible or gtag if one is added; no provider is installed. |

## Verified

- `node --test test/`: the new `test/site.test.mjs` passes, 14 of 14.
  - It runs the generated enquiry through Studio's real `intake()`. The result is one job, classified "Custom workdesk", with the selections in its notes. A second run adds nothing.
  - It checks for no price figures, no Studio links, labels on every control, alt text and sizes on every image, AI images captioned, unique ids, and working anchors.
- One existing Studio test ("daylight saving") fails on `main` too. This branch does not change it; the Studio branch already contains the fix.
- In the browser at 320, 375, 660, 768 and 1280 px: no horizontal overflow. Selections survive a reload and carry between pages. A double click sends one `enquiry_start`. Gallery arrows wrap around. Keyboard focus is visible.
- Studio (`*.workers.dev`, including `/api/`) still redirects to Cloudflare Access. The public GitHub Pages site returns 200 logged out. The `studio/*.html` files on Pages are redirect stubs only.

## Not verified

- **A real form submission end to end.** It would create a live enquiry in the operations sheet. Submit one yourself after merging, for example from the "Desk with storage" choice. Then check that it appears once in Jobs after the hourly reconciliation, and that its comments show the selections.
- **Successful submissions in analytics.** Google Forms does not tell the website when a form is sent, so count submissions from Form Responses 1 or Studio Jobs.

## Placeholders now live (replace when confirmed)

The owner approved publishing provisional values on 6 December 2026. Each one is a `<span class="tbc" data-placeholder="…">` in `foldaway-office.html`, so `grep data-placeholder` finds them all. The test suite fails if a price or a size in mm appears anywhere else.

| data-placeholder | Shown | Source of the placeholder |
|---|---|---|
| price-desk (twice) | From $2,800 | Placeholder, not costed |
| price-storage | From $4,500 | Placeholder, not costed |
| price-wall | From $7,500 | Placeholder, not costed |
| width | 1600 to 2800 mm | Studio's workdesk brief limits |
| height | up to 2300 mm | Studio's brief limit |
| closed-depth | about 400 mm | Studio's default depth |
| open-depth | about 600 mm | Placeholder |
| desk-height | about 730 mm | Typical desk height, not measured |
| clearance | about 1100 mm | Placeholder |
| photo, video | "Photo/Film coming soon" slots | Replace the slot's inner `div` with the `<img>` or `<video>` |

The page says the prices are provisional guides and that the written quotation is the price.

## Missing business inputs

1. **Measured dimensions** to replace the placeholders above: closed depth, open depth, desktop height, knee clearance and swing clearance, from a measured drawing of the built unit.
2. **A closed photograph matched to the open one**, from the same position. **Movement footage**: Drive `Marketing assets / Video / Desk` holds nine clips, for example `VID-20260720-WA0009.mp4`. Approve one for the site, and say whether people or the home are identifiable.
3. **Approved costing** to replace the placeholder guide prices. Also the **tax position** (Studio is set to not GST-registered; confirm before stating it publicly).
4. **Included vs optional**: confirm the lists on the product page. Lighting and the printer shelf are shown as optional.
5. **Supplier finish references and photos of real boards**, edge detail, and care instructions. The palette is still labelled illustrative.
6. **Case-study facts**: suburb, year, the brief, and whether the clients agree to be named. **Testimonials** only when supplied and approved.
7. **Paid stages and revision allowances**: whether consultation or design is charged, and how many revisions are included.
8. **Warranty, lead times and service area.** None are stated on the site.
9. **Google Form settings**: it told a signed-in browser "You've already responded", so "Limit to 1 response" may be on. That forces visitors to sign in to Google and blocks repeat enquiries; turn it off in Settings → Responses. Consider adding a question for the product, so it doesn't rely on Comments.
10. **Analytics provider**: choose one (Plausible suits a no-cookie policy) and add its snippet. The events are ready.
11. **Custom domain**: planned once the business is formalised. Until then the address is `rstrinati.github.io/Furnell-Strinati/`. When the domain arrives, add a `CNAME` file and the DNS records, then update the canonical and `og:url` tags in both pages.

## Ad-ready changes (branch `site/ad-ready`, 18 December 2026, not merged)

- **City choice.** The product page asks "Where is your home?" (Melbourne or Sydney). The answer goes into the enquiry's Comments as `City: …`. An ad link with `?city=sydney` or `?city=melbourne` preselects it and adds the city to the product page eyebrow.
- **Ad attribution.** The first `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` a visitor arrives with are kept in the browser for 30 days and added to Comments as `Found us via: …`. Tags are cleaned to short lower-case words, and the words that make Studio skip a response are removed.
- **Meta Pixel, off.** Put the pixel ID in `<meta name="fs-meta-pixel" content="">` on both pages to switch it on. It then sends PageView, ViewContent (product page) and Contact (enquiry form opened). Google Forms does not report submissions, so count real leads from Form Responses 1. Add a privacy notice before switching it on.
- **Service area copy.** Titles, descriptions, the "Do you work in my suburb?" answer and the footer now say the work is made in Melbourne for homes in Melbourne and Sydney. Merge only once Sydney installation is confirmed.

Ad link pattern: `foldaway-office.html?city=sydney&utm_source=facebook&utm_medium=paid&utm_campaign=foldaway-sydney&utm_content=reel-01`

## Graphics fixes (18 Dec 2026)

- The "Closed" and "Opening and closing" boxes on the Foldaway Office page are hidden (`hidden` on `.photo-slots`) until the closed photo and the opening clip exist. Remove `hidden` and swap each placeholder `div` for the image or video.
- Their captions now sit under each box instead of overlapping the section heading.
- The homepage line above the main heading now reads Melbourne and Sydney.

## Offcut Series shop page (branch `site/offcut-series`, 26 December 2026, not merged)

- New page `offcut-series.html` for the marble offcut pieces: six numbered pieces (first three as the first release), each with stone and finish placeholders, "Price on enquiry" and its own enquiry link.
- Each enquiry link opens the existing Google Form with only Comments prefilled ("Offcut Series enquiry: No. 0X, …"). They use `data-offcut`, not `data-enquire`, so the saved desk choices don't overwrite them. Studio registers them as one job each with product "To confirm"; the comment text avoids the word that would class them as a workdesk.
- "Offcut Series" is added to the nav on every public page.
- Open before merging: stone names per piece, stone and finish options, photos (grey "Photo to come" blocks now), collection and delivery wording, prices or "Price on enquiry", and agreement with Patrick to add marble objects to the F/S offer.

### Restructure into Furniture, Objects and Commissions (same branch, 26 December 2026)

- Offering statement on the homepage (`#studio`): a Melbourne design and making studio working in timber and stone, every piece starting as a drawing. Followed by "Two ways of making" (timber, stone, both together) and "Three ways in" (Furniture, Objects, Commissions).
- Nav on every public page: Furniture · Objects · Commissions · Studio · Enquire. Made to measure is still reached from the desk tiles and the Commissions page.
- New `commissions.html`: fitted joinery in timber, stone or both, a four-step brief-to-installation process and an enquiry link (`data-brief`, Comments only: "Commission enquiry: fitted joinery").
- `offcut-series.html` now sits under Objects; No. 06 side table is called the first piece of stone furniture, drawn the way the timber furniture is.
- Marble structures added to Commissions on Rico's word (26 Dec), marked "scope and approvals to confirm". Open, design fee and revisions, and the line about the side table sharing the timber design process (Rico said "probably").

## Offer clarity redesign (branch `site/offer-clarity`, 26 December 2026, not merged)

From the graphical audit of the live site (Claude Doc "F/S website graphical audit, 26 Dec 2026").

- Homepage hero: "Timber and stone, drawn and made in Melbourne." with three picture tiles for Furniture (desk render), Objects (generated Offcut image, labelled) and Commissions (front installation photo). The old "Made for the way you live" hero is gone; `#foldaway` and `#studio` anchors stay.
- New homepage Objects preview (four pieces), one merged "How we make" section, and an enquiry band with three routes (desk, stone piece, commission).
- Enquire in the nav goes to the page's own `#enquire` on the homepage, Objects and Commissions; desk pages keep the configurator.
- Commissions: the two bracketed placeholders now read as plain sentences. They are still `data-placeholder` spans (`structures-scope`, `design-fee`) to replace with confirmed wording.
- Offcut Series: travertine is no longer called a marble; cards line up; "Also in the series" is a sub-heading. All Google Form links open in a new tab.
- Desk renders sit on the stone tone (multiply blend) instead of white squares; headings left-aligned; sections share the logo's left edge; hero images capped to the screen height.
- Footer names furniture, objects and joinery in timber and stone, with links to the three.
- Test changes: the old hero assertion now checks the three offer tiles; the nav test allows `#enquire`; a new test fails on any visible square-bracket placeholder.
- Still to check: "drawn by two architects" (kept), and desk prices vs the 20 Dec discussion (unchanged).

## Design-led redesign (branch `site/design-led` on RStrinati/Furnell-Strinati, 27 December 2026, not merged)

Rico asked for a more design-focused site, premium products made lean. Built on top of `site/offer-clarity` (= live main 33974aa).

- New `design.css` loaded after `style.css` on every page: white ground, Familjen Grotesk (Google Fonts), quiet header with Enquire as an underlined link, light enquiry bands.
- Homepage: one centred line, then a triptych (Furniture, Objects, Commissions), a Foldaway Office feature showing the desk closed and open, a Collection grid (three desks, made to measure, six stone pieces, name left and price or Enquire right), a Commissions feature, "Premium pieces, made lean." with three facts already on the site, and three enquiry routes.
- Images: Offcut Series pieces re-rendered as 1000×1250 portraits on colour fields taken from each stone (`tools/render_offcut.py OUT fields`). Desk renders on a sage field with a wall shadow as `fs02-NNN(-closed)-field.webp` and `fs02-120-hero.webp` (`tools/render_glb.py` gains `bg`, `pad`). Finish-variant renders are unchanged for the configurator.
- `script.js` accepts the `-field` images on the desk pages.
- Going live: the F/S site now deploys from Strinati-Design/Furnell-Strinati (27 Dec). This branch is on the personal repo, so it has to be brought into the org repo before it can go live.

## Stone renders, menu fix, variations (27 Dec)
- Offcut Series images are now photorealistic Blender Cycles renders (tools/render_stone_cycles.py, run with the `bpy` package). They are still generated images, labelled as such, not photos of made pieces.
- Phone fix: the footer links shared the header's phone-menu rules and floated over the page; design.css now keeps them in the footer.
- Variations live on each product's own page: the homepage shows the Foldaway Office once; sizes, made to measure and the open/closed views are on foldaway-office.html.

## Stone Collection page (branch `site/stone-collection`, 27 December 2026, not merged)

- New page `stone-collection.html` under Objects: four larger stone pieces, each with a lead image, three more images, size, stone, finish, "Price on enquiry" and its own enquiry link (Comments only, starting "Stone Collection enquiry", so Studio intake files it as one job and not as a workdesk).
  - No. 01 Cross Table: round coffee table, 900 diameter x 400 high, 20 mm Arabescato slab with a 40 mm built-up rounded edge, solid oak base with crossed stretchers. Drawn after Rico's photo of a round marble table on a timber cross base.
  - No. 02 Ledge Mirror: 700 mm round mirror resting in a slot in a 660 x 140 x 70 Rosso Levanto ledge with a half-round front.
  - No. 03 Fluted Podium: mitred box in 30 mm vein-cut travertine, fluted on four faces; tall 300 x 300 x 900, low 400 x 400 x 450.
  - No. 04 Stack Candle Holder: core-drilled Carrara and Nero Portoro discs, stacked; tall (taper) and low (pillar).
- Homepage collection grid: the four pieces added after the desk. Objects page: a band linking to the Stone Collection.
- Images: `assets/stone/` (1000 x 1250 WebP and 480 x 600 thumbnails), all generated with `tools/render_stone_collection.py` (Blender Cycles, `pip install bpy==5.3.1`, run `python tools/render_stone_collection.py OUT_DIR [shot ...]`). Every image is labelled "Generated image" on the page; a test checks this.
- Not decided: names, prices, Patrick's agreement to the larger stone pieces, real photos once pieces are made.
- `design.css` cache key moved to v=fs3 on every page.

## Ply Collection page (branch `site/ply-collection`, 28 December 2026, not merged)

- New page `ply-collection.html` under Furniture: four birch ply pieces Rico picked on 28 Dec, each with a lead image, more images, size, material, top, "Price on enquiry" and its own enquiry link (Comments only, starting "Ply Collection enquiry", so Studio intake files it as one job and not as a workdesk).
  - F/S 03 Floating Bedside: wall-hung on the desk's aluminium cleat, one drawer with a finger scoop, ply or stone top (shown in Rosso Levanto).
  - F/S 04 Low Sideboard: inset doors between full-depth dividers, recessed plinth, ply or travertine top.
  - F/S 05 Cross Coffee Table: two laminated ply legs cross-halved at the centre, ply top or round Carrara top.
  - F/S 06 Hall Bench: laminated ply ends, shoe shelf and back rail with through tenons and bolts, ply or travertine seat.
- Homepage collection grid: the four pieces after the desk, and the note names the Ply Collection. Foldaway Office page: a band to the Ply Collection after the desks.
- Images: `assets/ply/` (1000 x 1250 WebP and 480 x 600 thumbnails), generated with `tools/render_ply_pieces.py` from the F/S 02 Builder's parts (`tools/ply-pieces.json`, written by the Builder's `tools/dump_pieces.rb`), so they match the SketchUp files. Every image is labelled "Generated image"; a test checks this.
- The pieces are built, priced and exported in the F/S 02 Builder 1.9.0 (project files, `fs02-sketchup/PLY-PIECES.md`).
- Not decided: names, prices (the Builder has sample prices), Patrick's check of the details, real photos once pieces are made.
## Text refined to the offerings (28 Dec)
- "Architect" wording removed: neither partner is a registered architect, and "architect" is a protected title in Victoria. The site now says the partners "trained in architecture".
- Homepage names the Stone Collection alongside the Offcut Series, and mentions storage bays beside the desk.
- Commissions describes smaller jobs and says jobs go up to $10,000 including installation (a data-placeholder span, job-limit), in line with the Victorian $10,000 domestic building limit.
- Text-only change in index.html, commissions.html and offcut-series.html, so it carries across to the Pages CMS branch.
- 28 Dec, on Rico's answer: the $10,000 figure is left out; "Generated image" labels removed (Rico: these are display images); collection pages end with "The images are renders of the designs."; the Foldaway Office section is off the homepage (it stays in the collection and on its own page).

## Restructure from the design review (28 Dec, preview branch site/restructure)
- Navigation: Timber, Stone, Custom Joinery, Studio, Enquire. New series pages timber.html and stone.html group every piece.
- Homepage: three category tiles, four selected pieces, a Studio section ("Designed with making in mind.") and one enquiry band with four routes (timber, stone, custom joinery, something else). The full catalogue grid moved to the series pages.
- Product pages: name above the image, sizes in mm, specification in a fold-out, extra views open in a lightbox (script.js).
- Custom joinery page: new headline, intro and four steps. Desk page: overseas comparison table removed.
- Copy: "made lean" headings replaced with design and material wording.
- tools/restructure_dec28.py records the one-off change.

## Phase 2 refinements (28 Dec, preview branch site/phase2)
- Image tags: "Concept visualisation", "Technical illustration", "Completed project" on every image card; set `--prov:none` in design.css to hide them all.
- Offcut Series pieces have their own anchors (desk-set, bookends, trays-and-boards, plinths-and-risers, candle-and-incense-holders, side-table); stone.html links to each.
- Homepage: phone layout stacks the three offers; new panel lines; Studio text; one enquiry step (script.js briefComments/briefURL) that opens the same Google Form with Comments only. Labels avoid "desk"/"office" so Studio never files them as a workdesk.
- Custom Joinery: five service types and a case study built from the three real installation photos.
- Desk enquiry: no 2400 mm wall when nothing is chosen; the caption shows the sent price when "Sent ready to hang" is picked (fs-prices-sent, from tools/prices.json); a slow 3D load can't replace a newer choice.
- Lightbox: previous/next, arrow keys, Escape, focus back to the thumbnail. Menu shows the current section (aria-current). Placeholder and note text darkened for contrast. Share images added to the collection pages.
- docs/ASSET-REGISTER.md and docs/PHASE2-NOTES.md (product references, photos needed, decisions).
