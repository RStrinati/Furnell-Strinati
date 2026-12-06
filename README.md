# Furnell Strinati — public website

Dependency-free static site for Furnell Strinati (F/S), design and joinery in Melbourne. Published by GitHub Pages from the root of `main` at https://rstrinati.github.io/Furnell-Strinati/.

- `index.html`: homepage. Introduces the Foldaway Office, then other joinery, finishes, process and enquiry.
- `foldaway-office.html`: Foldaway Office product page and configuration enquiry.
- `script.js`: menu, galleries, finish palette, saved enquiry choices that prefill the Google Form's Comments question, and privacy-safe events.
- `style.css`: the whole site's styles.
- `marketing/`: marketing artwork, not published. Includes the Foldaway Office section diagram as SVG and PNG.
- `assets/`: images. AI-generated images must stay captioned as such.

Enquiries go to the existing Google Form. Studio's hourly reconciliation registers each response as one job. Do not put the words test, dummy, sample or testing in prefilled text: Studio skips those responses.

The private Studio (Cloudflare Worker, `worker/`, `private/`, `_engines/`) is excluded from Pages by `_config.yml` and stays behind Cloudflare Access. See STUDIO.md. `studio/*.html` are redirect stubs only.

## Preview and test

```
python3 -m http.server 8000     # then open http://localhost:8000/
node --test test/
```

`test/site.test.mjs` checks the public pages: no prices or Studio links, labelled controls, image alt text, and an enquiry that survives Studio intake. See WEBSITE-HANDOVER.md for open business inputs.

SOCIAL-STARTER.md holds social profile copy from the original concept.
