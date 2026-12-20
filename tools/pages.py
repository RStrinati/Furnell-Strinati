# Writes the public pages. Run from the repo root: python3 tools/pages.py
BASE = "https://rstrinati.github.io/Furnell-Strinati/"
V = "fs14"
def tbc(key, text): return f'<span class="tbc" data-placeholder="{key}">{text}</span>'
import json, os
# Confirmed prices (incl GST, CNC-cut) come from tools/prices.json. With no file, pages say "Price to be confirmed".
PRICES = json.load(open("tools/prices.json")) if os.path.exists("tools/prices.json") else None
FINISH_NAMES = [("ply", "Birch plywood"), ("white", "White melamine"), ("oak", "Oak board"), ("mdf", "Painted MDF")]
def money(n): return f"${n:,.0f}"
def price(key, n): return f'<span class="price" data-price="{key}">{money(n)}</span>'
def from_price(ref):
    if not PRICES: return tbc("price-model", "Price to be confirmed")
    n = PRICES["models"][ref]["ply"]["fitted"]
    return f'From {price(f"{ref}-ply-fitted", n)} fitted'
def finish_table(ref):
    if not PRICES: return ""
    rows = "".join(f'<tr><th scope="row">{name}</th><td>{price(f"{ref}-{k}-fitted", PRICES["models"][ref][k]["fitted"])}</td><td>{price(f"{ref}-{k}-sent", PRICES["models"][ref][k]["sent"])}</td></tr>' for k, name in FINISH_NAMES)
    return f'<table class="finish-prices"><caption>Prices by finish, including GST</caption><thead><tr><th scope="col">Finish</th><th scope="col">Fitted</th><th scope="col">Sent ready to hang</th></tr></thead><tbody>{rows}</tbody></table><p class="note">Sent ready to hang is before freight. We confirm the price in writing once we have checked your wall.</p>'
PRICE_NOTE = "Prices include GST. We confirm yours in writing once we have checked your wall." if PRICES else "Prices for the three ready-to-order desks are being finalised. Ask and we'll send one."
PRICE_DATA = f'<script type="application/json" id="fs-prices">{json.dumps({r: {k: v["fitted"] for k, v in m.items()} for r, m in PRICES["models"].items()})}</script>' if PRICES else ""

def head(title, desc, path, image, extra=""):
    return f'''<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}"><meta name="fs-meta-pixel" content=""><link rel="canonical" href="{BASE}{path}"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:url" content="{BASE}{path}"><meta property="og:image" content="{BASE}{image}"><meta name="theme-color" content="#242522"><link rel="stylesheet" href="style.css?v={V}"><link rel="icon" href="assets/icon.svg?v=fs1">{extra}</head>
'''
def header(home=False):
    p = "foldaway-office.html"
    return f'''<a class="skip" href="#main">Skip to content</a><header><a href="./" class="logo" aria-label="Furnell Strinati home"><b>F/S</b> Furnell Strinati</a><button class="menu" aria-expanded="false" aria-controls="navigation">Menu</button><nav id="navigation"><a href="{p}#desks">Desks</a><a href="made-to-measure.html">Made to measure</a><a href="{p}#process">How it works</a><a class="button small" href="{p}#configure">Enquire</a></nav></header>
'''
FOOT = f'''<footer><a href="./" class="logo" aria-label="Furnell Strinati home"><b>F/S</b> Furnell Strinati</a><div>Design &amp; Joinery<br>Made in Melbourne, for Melbourne and Sydney</div><a href="#main">Back to top ↑</a></footer><script src="script.js?v={V}"></script></body></html>
'''
MODELS = [
  ("100", 1000, "For a laptop or a single screen."),
  ("120", 1200, "For a laptop and a screen, or one wide screen."),
  ("160", 1600, "For two screens side by side."),
]
def tiles(heading_id):
    out = []
    for ref, w, suits in MODELS:
        out.append(f'''<a class="tile" href="fs02-{ref}.html"><span class="tile-image"><img src="assets/desks/fs02-{ref}.webp" width="1000" height="1000" loading="lazy" decoding="async" alt="F/S 02 · {ref} desk, open"></span><span class="tile-name">F/S 02 · {ref}</span><span class="tile-line">{tbc("model-width", f"{w} mm")} wide</span><span class="tile-price">{from_price(ref)}</span></a>''')
    out.append(f'''<a class="tile" href="made-to-measure.html"><span class="tile-image photo"><img src="assets/foldaway/desk-front.webp" width="1536" height="1152" loading="lazy" decoding="async" alt="A made-to-measure Foldaway Office, installed, with shelves and drawers beside the desk"></span><span class="tile-name">Made to measure</span><span class="tile-line">Sized to your wall, with storage beside</span><span class="tile-price">Quoted for your wall</span></a>''')
    return '<div class="tiles">' + "".join(out) + '</div>'

# ---------- Foldaway Office hub ----------
office = head("Foldaway Office — Furnell Strinati, Melbourne and Sydney",
  "A desk that folds away into the wall when work is done. Three ready-to-order sizes or made to measure, made in Melbourne, fitted in Melbourne and Sydney or sent ready to hang.",
  "foldaway-office.html", "assets/desks/fs02-120.webp") + '<body data-product="Foldaway Office">' + header() + f'''
<main id="main">
<section class="hero product-hero"><div class="hero-copy"><p class="eyebrow"><a href="./">Furnell Strinati</a> / Foldaway Office<span data-city-label hidden></span></p><h1>Foldaway Office</h1><p class="lead">A desk that folds away into the wall when work is done. Made in Melbourne, fitted in Melbourne and Sydney, or sent ready to hang.</p><a class="button" href="#desks">Choose your desk</a><a class="text-link" href="#configure">Enquire</a></div>
<figure class="hero-image">
  <img src="assets/foldaway/desk-front.webp" width="1536" height="1152" fetchpriority="high" alt="Installed Foldaway Office from the front: desktop open, screens inside, open shelves either side and the printer shelf pulled out">
  <figcaption>Actual installation, open</figcaption>
</figure></section>

<section id="desks" class="section desks" aria-labelledby="desks-title">
  <h2 id="desks-title">Choose your desk.</h2>
  {tiles("desks-title")}
  <p class="note provisional">{PRICE_NOTE}</p>
</section>

<section id="fitted" class="section product-grid fitted" aria-labelledby="fitted-title">
  <div><p class="eyebrow">Why F/S</p><h2 id="fitted-title">Made here, fitted or ready to hang.</h2><p>How the Foldaway Office compares with a fold-down desk shipped from overseas.</p></div>
  <table class="compare">
    <thead><tr><th scope="col"><span class="visually-hidden">Compare</span></th><th scope="col">Foldaway Office</th><th scope="col">Shipped fold-down desk</th></tr></thead>
    <tbody>
      <tr><th scope="row">Made</th><td>Made to order in Melbourne</td><td>Made overseas</td></tr>
      <tr><th scope="row">Size</th><td>Three ready sizes, or made to your wall</td><td>A set of catalogue sizes</td></tr>
      <tr><th scope="row">Fitting</th><td>Fitted by us in Melbourne and Sydney, or sent assembled with a wall kit</td><td>Usually fixed to the wall yourself</td></tr>
      <tr><th scope="row">Price</th><td>Quoted in Australian dollars, with GST shown</td><td>Shipping and import charges can be added</td></tr>
    </tbody>
  </table>
</section>

<section id="how" class="section foldaway" aria-labelledby="installation-photos">
  <p class="eyebrow">Actual installation</p><h2 id="installation-photos">A Foldaway Office at home.</h2>
  <div class="foldaway-carousel" role="group" aria-roledescription="carousel" aria-labelledby="installation-photos">
    <ul id="foldaway-gallery" class="foldaway-gallery" tabindex="0" aria-label="Installation photos. Use the arrow keys to move between photos.">
      <li><figure><a href="assets/foldaway/desk-front.webp"><img src="assets/foldaway/desk-front.webp" width="1536" height="1152" loading="lazy" decoding="async" alt="Installed desk from the front, with the worktop open and printer shelf extended"></a><figcaption>Open, printer shelf out.</figcaption></figure></li>
      <li><figure><a href="assets/foldaway/room-view.webp"><img src="assets/foldaway/room-view.webp" width="1536" height="1152" loading="lazy" decoding="async" alt="Wide view of the installed desk beside the dining table and sofa"></a><figcaption>Wall-hung beside the dining table.</figcaption></figure></li>
      <li><figure><a href="assets/foldaway/joinery-side.webp"><img src="assets/foldaway/joinery-side.webp" width="1152" height="1536" loading="lazy" decoding="async" alt="Side view of the installed plywood cabinetry and its open printer shelf"></a><figcaption>Shelves, printer shelf and drawers.</figcaption></figure></li>
    </ul>
    <div class="foldaway-controls" hidden>
      <button type="button" data-step="-1" aria-controls="foldaway-gallery">Previous</button>
      <span class="foldaway-status" role="status">1 of 3</span>
      <button type="button" data-step="1" aria-controls="foldaway-gallery">Next</button>
    </div>
  </div>
</section>

<section id="process" class="section process" aria-labelledby="process-title"><p class="eyebrow">How it works</p><h2 id="process-title">Four steps.</h2><div class="steps four">
  <article><span class="line-icon">01</span><h3>Enquire</h3><p>Pick a desk and finish, and tell us where you live.</p></article>
  <article><span class="line-icon">02</span><h3>Confirm</h3><p>We check your wall and send a written quotation.</p></article>
  <article><span class="line-icon">03</span><h3>Make</h3><p>We make it to order in our Melbourne workshop.</p></article>
  <article><span class="line-icon">04</span><h3>Fit or send</h3><p>We fit it in Melbourne and Sydney, or send it ready to hang.</p></article>
</div></section>

<section id="configure" class="section enquiry" aria-labelledby="configure-title">
  <div><p class="eyebrow">Enquire</p><h2 id="configure-title">Start your enquiry.</h2><p>Pick your desk and finish. We add your choices to the enquiry and come back with a price.</p><figure class="plan"><div id="wall-drawing"></div><figcaption id="plan-caption">Your choice, shown open.</figcaption></figure></div>
  <form id="configure-form" novalidate aria-labelledby="configure-title">
    <fieldset><legend>Which desk?</legend>
      <label class="choice"><input type="radio" name="configuration" value="m100"> F/S 02 · 100</label>
      <label class="choice"><input type="radio" name="configuration" value="m120"> F/S 02 · 120</label>
      <label class="choice"><input type="radio" name="configuration" value="m160"> F/S 02 · 160</label>
      <label class="choice"><input type="radio" name="configuration" value="storage"> Made to measure</label>
      <label class="choice"><input type="radio" name="configuration" value="unsure"> Not sure yet</label>
    </fieldset>
    <label for="cfg-finish">Finish</label>
    <select id="cfg-finish" name="finish"><option value="">Not sure yet</option><option value="ply">Birch plywood</option><option value="white">White melamine</option><option value="oak">Oak board</option><option value="mdf">Painted MDF</option></select>
    <label for="cfg-delivery">Fitted or sent?</label>
    <select id="cfg-delivery" name="delivery"><option value="">Not sure yet</option><option value="fitted">Fitted by us</option><option value="sent">Sent ready to hang</option></select>
    <label for="cfg-city">Where is your home?</label>
    <select id="cfg-city" name="city"><option value="">Choose a city</option><option value="melbourne">Melbourne</option><option value="sydney">Sydney</option></select>
    <div class="field-grid" id="wall-size" hidden>
      <label>Wall width (mm)<input name="width" type="number" inputmode="numeric" min="300" max="6000" step="10" placeholder="e.g. 1800"></label>
      <label>Wall height (mm)<input name="height" type="number" inputmode="numeric" min="300" max="6000" step="10" placeholder="e.g. 2400"></label>
    </div>
    <a class="button light" data-enquire target="_blank" rel="noopener" href="https://forms.gle/fJ7GCY5B9RoqRQf9A">Continue to the enquiry form</a>
    <p class="note">Opens Google Forms in a new tab with your choices filled in. <span data-summary></span></p>
    <div id="handoff" class="handoff" hidden>
      <h3>What happens next</h3>
      <ol><li>Submit the form in the new tab.</li><li>We reply to confirm your wall and send a price.</li></ol>
    </div>
  </form>
</section>
{PRICE_DATA}</main>
''' + FOOT
open("foldaway-office.html", "w").write(office)

# ---------- desk pages ----------
for ref, w, suits in MODELS:
    page = head(f"F/S 02 · {ref} Foldaway Office — Furnell Strinati",
      f"The F/S 02 · {ref} fold-down wall desk, made in Melbourne. {suits} Fitted in Melbourne and Sydney or sent ready to hang.",
      f"fs02-{ref}.html", f"assets/desks/fs02-{ref}.webp") + '<body data-product="Foldaway Office">' + header() + f'''
<main id="main">
<section class="section desk-page" aria-labelledby="desk-title">
  <div class="desk-images">
    <img id="desk-main" src="assets/desks/fs02-{ref}.webp" width="1000" height="1000" fetchpriority="high" alt="F/S 02 · {ref}, open">
    <div class="desk-thumbs" role="group" aria-label="Pictures">
      <button type="button" data-image="assets/desks/fs02-{ref}.webp" data-alt="F/S 02 · {ref}, open" aria-pressed="true"><img src="assets/desks/fs02-{ref}.webp" width="1000" height="1000" alt="Open view" loading="lazy">Open</button>
      <button type="button" data-image="assets/desks/fs02-{ref}-closed.webp" data-alt="F/S 02 · {ref}, closed" aria-pressed="false"><img src="assets/desks/fs02-{ref}-closed.webp" width="1000" height="1000" alt="Closed view" loading="lazy">Closed</button>
    </div>
  </div>
  <div class="desk-info">
    <p class="eyebrow"><a href="foldaway-office.html#desks">Foldaway Office</a> / Ready to order</p>
    <h1 id="desk-title">F/S 02 · {ref}</h1>
    <p class="desk-price">{from_price(ref)}{", including GST" if PRICES else ""}</p>
    <p class="lead">{suits} Folds flat to the wall when work is done.</p>
    <dl class="spec">
      <dt>Width</dt><dd>{tbc("model-width", f"{w} mm")}</dd>
      <dt>Closed</dt><dd>{tbc("model-closed", f"{w} × 720 × 266 mm")}</dd>
      <dt>Desktop</dt><dd>{tbc("open-depth", "600 mm")} deep, at {tbc("desk-height", "750 mm")}</dd>
      <dt>Open</dt><dd>About {tbc("clearance", "848 mm")} from the wall</dd>
    </dl>
    {finish_table(ref)}
    <p><a class="button" href="foldaway-office.html?model=m{ref}#configure" data-model="m{ref}">Enquire about this desk</a> <button type="button" class="text-link view3d" data-view="FS02-{ref}" aria-controls="viewer">View in 3D</button></p>
    <details class="more"><summary>What's included</summary><ul><li>Birch plywood with a natural oil finish. Other finishes are chosen in the enquiry.</li><li>An LED light that turns on as you open it.</li><li>Two cable outlets, locking stays and magnetic catches.</li><li>The F/S hang rail: a wall plate fixed to studs or masonry, with an aluminium cleat the desk hangs on. We supply the right fixings for your wall.</li></ul></details>
    <details class="more"><summary>Fitted or sent</summary><ul><li>Fitted by us in Melbourne and Sydney.</li><li>Or sent assembled and ready to hang, with a wall kit and a plug-in light, so no electrician is needed.</li></ul></details>
  </div>
  <div id="viewer" class="viewer" hidden>
    <div class="viewer-bar"><p id="viewer-title" class="model-name"></p>
      <div class="viewer-states" role="group" aria-label="Show the desk"><button type="button" data-state="open" aria-pressed="true">Open</button><button type="button" data-state="closed" aria-pressed="false">Closed</button></div>
      <button type="button" id="viewer-close" class="text-link">Close</button></div>
    <div id="viewer-stage" class="viewer-stage" role="img" aria-label="3D model of the desk"></div>
    <p class="note">Drag to turn, scroll or pinch to zoom. A 3D model, not a photograph.</p>
  </div>
</section>
<section class="section desks more-desks" aria-labelledby="more-title"><h2 id="more-title">All desks.</h2>{tiles("more-title")}</section>
</main>
''' + FOOT
    open(f"fs02-{ref}.html", "w").write(page)

# ---------- made to measure ----------
mtm = head("Made-to-measure Foldaway Office — Furnell Strinati",
  "A Foldaway Office made for your wall, with shelving and drawers beside the desk. Made in Melbourne, fitted in Melbourne and Sydney.",
  "made-to-measure.html", "assets/foldaway/desk-front.webp") + '<body data-product="Foldaway Office">' + header() + f'''
<main id="main">
<section class="hero product-hero"><div class="hero-copy"><p class="eyebrow"><a href="foldaway-office.html#desks">Foldaway Office</a> / Made to measure</p><h1>Made to measure.</h1><p class="lead">A Foldaway Office drawn for your wall, with shelving and drawers built in beside the desk.</p><a class="button" href="foldaway-office.html?config=storage#configure">Enquire</a></div>
<figure class="hero-image">
  <img src="assets/foldaway/desk-front.webp" width="1536" height="1152" fetchpriority="high" alt="A made-to-measure Foldaway Office, open, with shelves and drawers either side">
  <figcaption>Actual installation, open</figcaption>
</figure></section>

<section id="options" class="section product-grid" aria-labelledby="options-title">
  <div><p class="eyebrow">Made to measure</p><h2 id="options-title">Three ways to start.</h2><p>Every made-to-measure desk starts with a drawing of your wall to approve.</p></div>
  <div class="cards">
    <article><h3>Desk only</h3><p>Cabinet and fold-down desktop.</p><p class="guide">From {tbc("price-desk", "$2,800")}</p></article>
    <article><h3>Desk with storage</h3><p>Plus shelves, cupboards or drawers.</p><p class="guide">From {tbc("price-storage", "$4,500")}</p></article>
    <article><h3>Integrated wall</h3><p>Part of a full wall of joinery.</p><p class="guide">From {tbc("price-wall", "$7,500")}</p></article>
    <p class="note provisional">Provisional guide prices. Your written quotation is the price.</p>
  </div>
</section>

<section id="size" class="section product-grid" aria-labelledby="size-title">
  <div><p class="eyebrow">Provisional guide</p><h2 id="size-title">Sizes.</h2><p>Final sizes are set at the site measure.</p></div>
  <dl class="spec">
    <dt>Width</dt><dd>{tbc("width", "1600 to 2800 mm")}</dd>
    <dt>Height</dt><dd>Up to {tbc("height", "2300 mm")}</dd>
    <dt>Depth closed</dt><dd>About {tbc("closed-depth", "400 mm")}</dd>
    <dt>Desktop</dt><dd>About {tbc("open-depth", "600 mm")} deep, {tbc("desk-height", "730 mm")} high</dd>
  </dl>
</section>

<section class="section product-grid" aria-labelledby="concept-title">
  <div><p class="eyebrow">Concept</p><h2 id="concept-title">What it could look like.</h2><p>Configuration, size, finish, fittings and access to your home all affect the price.</p></div>
  <figure class="concept"><img src="assets/foldaway/ai-visualization.webp" width="1448" height="1086" loading="lazy" decoding="async" alt="Concept image of a wall-mounted timber workspace with the desktop open and shelving on either side"><figcaption>AI-generated concept visualisation, not a built project.</figcaption></figure>
</section>
</main>
''' + FOOT
open("made-to-measure.html", "w").write(mtm)

# ---------- home ----------
home = head("Furnell Strinati — Foldaway Office and fitted joinery, Melbourne and Sydney",
  "Furnell Strinati designs and makes fitted furniture in Melbourne, including the Foldaway Office: a desk that folds away into the wall. Fitted in Melbourne and Sydney or sent ready to hang.",
  "", "assets/foldaway/room-view.webp") + '<body>' + header(True) + f'''
<main id="main"><section class="hero"><div class="hero-copy"><p class="eyebrow">Design &amp; joinery / Melbourne and Sydney</p><h1>Made for<br>the way<br>you live.</h1><p class="lead">Our Foldaway Office is a desk that folds away into the wall when work is done.</p><a class="button" href="foldaway-office.html#desks">Choose your desk</a><a class="text-link" href="foldaway-office.html#configure">Enquire</a></div>
<figure class="hero-image">
  <img src="assets/foldaway/room-view.webp" width="1536" height="1152" fetchpriority="high" alt="A wall-hung timber Foldaway Office, open, with its monitor inside, beside a dining table and sofa">
  <figcaption>Foldaway Office · Actual installation</figcaption>
</figure></section>

<section id="foldaway" class="section desks" aria-labelledby="foldaway-title">
  <h2 id="foldaway-title">Choose your desk.</h2>
  {tiles("foldaway-title")}
</section>

<section id="approach" class="section product-grid" aria-labelledby="approach-title">
  <div><p class="eyebrow">Furnell Strinati</p><h2 id="approach-title">Made in Melbourne by two architects.</h2></div>
  <div><p>Both founders trained in architecture, so every piece starts with a drawing. We make each one to order in our Melbourne workshop.</p><p>Beyond the Foldaway Office, we make fitted joinery for living rooms, under stairs, shelving and studies. <a class="text-link" href="foldaway-office.html#configure">Tell us what you need</a></p></div>
</section>

<section class="faq section"><h2>Before you enquire</h2><div><details><summary>Do I need drawings?</summary><p>No. A photo and rough measurements are enough.</p></details><details><summary>Can you send it?</summary><p>Yes. The three ready-to-order desks can be sent assembled and ready to hang, with a wall kit.</p></details><details><summary>Do you work in my suburb?</summary><p>We make everything in Melbourne and fit in Melbourne and Sydney. Include your suburb when you enquire.</p></details></div></section>
<section id="enquire" class="section enquiry"><div><p class="eyebrow">Enquiries</p><h2>Tell us about<br>your space.</h2></div><div><p>Pick a desk and finish, or tell us about the joinery you have in mind.</p><a class="button light" href="foldaway-office.html#configure">Start an enquiry</a><p class="note"><a class="text-link" data-enquire href="https://forms.gle/fJ7GCY5B9RoqRQf9A">Or go straight to our enquiry form</a> <span data-summary></span></p></div></section></main>
''' + FOOT
open("index.html", "w").write(home)
print("pages written")
