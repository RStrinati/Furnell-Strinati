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

## On-site enquiry form (branch site/onsite-enquiry)

The Foldaway Office page can take enquiries itself instead of opening the Google Form. It stays off, and the Google Form link stays, until both `<meta name="fs-enquiry">` (the Studio address ending `/enquire`) and `<meta name="fs-turnstile">` (the Turnstile site key) are filled in on both pages. Once on, the homepage's enquire links go to the product page form.

What happens on send: the browser posts to Studio's `/enquire` route (`worker/enquire.mjs`). It accepts only the GitHub Pages origin, JSON under 8 KB and a passed Turnstile check for this hostname; a hidden field catches simple bots. The enquiry is written to `Form Responses 1` in the same six columns as the Google Form, so the hourly registration files it as a job as usual (or straight away when `REGISTER_FORMS` is `on`). Then, if Brevo is set up, both partners get an alert with Reply-To set to the customer, and, if `ENQUIRY_CONFIRM` is `on`, the customer gets a short confirmation. A failed email never loses the enquiry; a failed save shows the visitor an error and the Google Form link.

Setup, all free:

1. Cloudflare dashboard, Turnstile: add a widget for hostname `rstrinati.github.io`, Managed. Copy the site key and the secret key.
2. Cloudflare Zero Trust, Access, Applications: add a self-hosted application for the Studio hostname with path `/enquire` and one Bypass policy (Everyone), the same way as the `/q/` one. Without it Access blocks the form.
3. Brevo: open a free account, add and verify the sender address under Senders, and create an API key under SMTP & API.
4. Worker settings (furnell-strinati, Variables and secrets): secrets `TURNSTILE_SECRET` and `BREVO_API_KEY`; variables `ENQUIRY_FROM` (the verified Brevo sender), `ENQUIRY_ALERT_TO` (both partners, comma separated) and, optionally, `ENQUIRY_CONFIRM` = `on`.
5. Put the site key in both pages' `fs-turnstile` meta and the Studio address plus `/enquire` in `fs-enquiry`, deploy the Worker, then merge.

A customer confirmation sent from a Gmail address through Brevo may be filtered as spam; leave `ENQUIRY_CONFIRM` off until there is a custom domain with its own sender.
