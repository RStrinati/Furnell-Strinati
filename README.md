# Form & Front — Melbourne kitchen website concept

Responsive, dependency-free static website, ready for GitHub Pages. Working name only: confirm business-name availability before launch.

## Preview
Open index.html directly, or run `python3 -m http.server 8000` in this directory.

## GitHub Pages
Create a repository called `melbourne-kitchens`, upload this folder's contents to the repository root, then select Settings → Pages → Deploy from a branch → main → / (root). No build step is required. All asset links are relative, so project Pages URLs work.

## Enquiry brief
The enquiry section lets a visitor choose a product, a finish direction and a rough width. Nothing is stored or sent by the site: the brief is copied to the clipboard and the Google Form opens in a new tab for the visitor to paste it into the comments box. The product wording matches the keywords Studio intake reads (desk/office, media/entertainment).

To fill the comments box automatically, open the form in Google Forms, choose ⋮ → Get pre-filled link, type `BRIEF` in the comments question, copy the link and paste it into `data-prefill=""` on `#brief-submit` in index.html.

## Included
- Responsive landing page with mobile navigation and keyboard focus styles.
- Five selectable illustrative finishes.
- Native expandable FAQs.
- Validated project brief form that downloads locally; no server, analytics or personal-data collection.
- Social profile and launch copy in SOCIAL-STARTER.md.

## Before commercial launch
Replace working brand throughout; confirm contact email, social handles, scope, material range, cabinet compatibility, service area and lead times. Wire an actual enquiry endpoint or verified email address before taking enquiries. Replace stock imagery with approved original photography. Remove concept labels only once statements are substantiated. Add the actual business privacy details if collecting data. No pricing, certification, testimonials or completed projects have been invented.

## Imagery
Unsplash stock kitchen photograph, used as clearly labelled inspiration:
https://images.unsplash.com/photo-1556912172-45b7abe8b7e1
https://unsplash.com/license
No Plykea images, logos or source code are included. The materials study is CSS, an illustrative colour study rather than product photography.
