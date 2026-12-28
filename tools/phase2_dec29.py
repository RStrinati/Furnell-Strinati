"""One-off Phase 2 refinements from Rico's second assessment (28 Dec). Run once from the repo root."""
import re
from pathlib import Path

PAGES = ['index.html', 'timber.html', 'stone.html', 'commissions.html', 'foldaway-office.html', 'made-to-measure.html',
         'fs02-100.html', 'fs02-120.html', 'fs02-160.html', 'offcut-series.html', 'stone-collection.html', 'ply-collection.html']
BASE = 'https://rstrinati.github.io/Furnell-Strinati/'


def rd(f):
    return Path(f).read_text(encoding='utf-8')


def wr(f, t):
    Path(f).write_text(t, encoding='utf-8')


def sub1(t, a, b, f=''):
    assert a in t, (f, a[:90])
    return t.replace(a, b)


# ---- 1. Provenance tags: one discreet label per image, switched off in design.css with --prov:none ----
def provenance(src):
    if re.match(r'assets/(ply|stone|offcut)/', src) or 'ai-visualization' in src:
        return 'Concept visualisation'
    if src.startswith('assets/desks/'):
        return 'Technical illustration'
    if re.match(r'assets/foldaway/(desk-front|joinery-side|room-view)', src):
        return 'Completed project'
    return None


HOLDERS = (r'(<(span|figure|a) class="(?:[^"]*\b)?(?:item-image|panel-image|tile-image|feature-image|piece-image|hero-image)\b[^"]*"[^>]*>)'
           r'(\s*<img\b[^>]*>)(\s*<span class="tag[^"]*">[^<]*</span>)?(\s*<figcaption>.*?</figcaption>)?(\s*</\2>)')


def tag_images(t):
    def one(m):
        open_, img, cap, close = m.group(1), m.group(3), m.group(5) or '', m.group(6)
        src = re.search(r'src="([^"?]+)', img).group(1)
        label = provenance(src)
        if not label or (cap and label != 'Concept visualisation'):
            return open_ + img + cap + close
        return open_ + img + f'<span class="tag prov">{label}</span>' + cap + close
    return re.sub(HOLDERS, one, t, flags=re.S)


for f in PAGES:
    t = rd(f)
    t = tag_images(t)
    t = t.replace('design.css?v=fs4', 'design.css?v=fs5').replace('script.js?v=fs16', 'script.js?v=fs17').replace('style.css?v=fs20', 'style.css?v=fs21')
    wr(f, t)

# The note at the foot of each collection now sits under the intro instead, where it is seen first.
for f in ['stone-collection.html', 'ply-collection.html', 'offcut-series.html']:
    t = rd(f)
    t = re.sub(r'\s*The images are renders of the designs\.', '', t)
    t = t.replace('<p class="note"></p>', '').replace('<p class="note"> Sizes can change', '<p class="note">Sizes can change')
    wr(f, t)

# ---- 2. Offcut Series: one anchor per piece, and the Stone page links straight to each ----
OFFCUT_IDS = ['desk-set', 'bookends', 'trays-and-boards', 'plinths-and-risers', 'candle-and-incense-holders', 'side-table']
t = rd('offcut-series.html')
for pid in OFFCUT_IDS:
    t = t.replace('<article class="piece"><div class="piece-head">', f'<article class="piece" id="{pid}"><div class="piece-head">', 1)
assert all(f'id="{p}"' for p in OFFCUT_IDS)
t = sub1(t, re.search(r'<p class="lead">Small pieces in marble and travertine[^<]*</p>', t).group(0),
         '<p class="lead">Working with what remains. Our Offcut Series explores what surplus natural stone can become. Each piece follows the size, colour and veining of the stone we have, so no two batches are quite the same.</p>', 'offcut')
wr('offcut-series.html', t)

t = rd('stone.html')
names = ['No. 01 Desk set', 'No. 02 Bookends', 'No. 03 Trays and boards', 'No. 04 Plinths', 'No. 05 Candle holders', 'No. 06 Side table']
for pid, name in zip(OFFCUT_IDS, names):
    t = re.sub(r'<a class="item" href="offcut-series.html#pieces">((?:(?!</a>).)*?' + re.escape(name) + ')',
               lambda m: f'<a class="item" href="offcut-series.html#{pid}">' + m.group(1), t, count=1, flags=re.S)
assert 'offcut-series.html#pieces"' not in t.split('<section id="enquire"')[0]
t = sub1(t, '<p class="lead">An exploration of material, geometry and form. Furniture and objects in marble and travertine, made from offcuts and slab ends wherever we can.</p>\n  <p class="lead">The character of each stone shapes the design, so every piece is a little different.</p>',
         '<p class="lead">An exploration of material, geometry and form. Furniture and objects in marble and travertine, made from slab remnants and offcuts wherever we can. The character of each stone shapes the design.</p>', 'stone')
t = sub1(t, 'Working with what remains. Small pieces made in batches from surplus stone, each one following the size, colour and veining of the stone we have.',
         'Working with what remains. Smaller pieces made in batches from surplus stone, each one following the size, colour and veining of the stone we have.', 'stone')
t = sub1(t, 'Tables, a mirror and podiums, built from slab so they look solid without the weight of a block.',
         'Larger pieces for living with: a coffee table, a mirror on a ledge, fluted podiums and a side table, built from slab so they look solid without the weight of a block.', 'stone')
wr('stone.html', t)

t = rd('timber.html')
t = sub1(t, '<p class="lead">Furniture designed around the way we live. Made in birch ply with the edges left showing and the details worked out, with selected pieces made to your size, finish and material.</p>\n  <p class="lead">Designed and made in Melbourne, with optional natural stone tops.</p>',
         '<p class="lead">Furniture designed around everyday living. We work in birch plywood with the edges left showing and the details worked out, so each piece can adapt to your space, finish and material.</p>\n  <p class="lead">Designed and made in Melbourne, with optional natural stone tops.</p>', 'timber')
# Each card says what the piece is for, not the same line four times.
for a, b in [('<span class="item-note">Birch ply, stone top optional</span></a>', None)]:
    pass
notes = {'ply-collection.html#floating-bedside': 'Wall-hung bedside with one drawer. Birch ply, stone top optional',
         'ply-collection.html#low-sideboard': 'Low sideboard with inset doors. Birch ply, stone top optional',
         'ply-collection.html#cross-coffee-table': 'Coffee table on a slotted base that packs flat. Birch ply, stone top optional',
         'ply-collection.html#hall-bench': 'Entry bench with a shoe shelf. Birch ply, stone seat optional'}
for f in ['timber.html', 'index.html']:
    tt = t if f == 'timber.html' else rd(f)
    for href, note in notes.items():
        tt = re.sub(r'(<a class="item" href="' + re.escape(href) + r'">(?:(?!</a>).)*?<span class="item-note">)[^<]*(</span>)',
                    lambda m: m.group(1) + note + m.group(2), tt, flags=re.S)
    if f == 'timber.html':
        t = tt
    else:
        wr(f, tt)
wr('timber.html', t)

# ---- 3. Homepage: panel lines, image sizes, Studio, and one enquiry step ----
t = rd('index.html')
for a, b in [
    ('<img src="assets/ply/collection-01.webp?v=p1" width="1600" height="1000"', '<img src="assets/ply/collection-01.webp?v=p1" width="1000" height="1250"'),
    ('<img src="assets/stone/collection-01.webp?v=s1" width="1600" height="1000"', '<img src="assets/stone/collection-01.webp?v=s1" width="1000" height="1250"'),
    ('<span class="panel-line">The Foldaway Office and furniture in birch ply</span>', '<span class="panel-line">Furniture designed for everyday living</span>'),
    ('<span class="panel-line">Furniture and objects in marble and travertine</span>', '<span class="panel-line">Furniture and objects shaped by natural stone</span>'),
    ('<span class="panel-line">Designed around your space</span>', '<span class="panel-line">Thoughtfully designed around your space</span>'),
]:
    t = sub1(t, a, b, 'index')
studio = re.search(r'<section id="studio".*?</section>', t, re.S).group(0)
t = t.replace(studio, '''<section id="studio" class="studio warm" aria-labelledby="studio-title">
  <h2 id="studio-title">Designed with making in mind.</h2>
  <p class="studio-lead">Furnell Strinati is an independent design and making studio in Melbourne, exploring the relationship between materials, form and everyday living.</p>
  <p class="studio-lead">We are two partners who trained in architecture. We develop furniture, objects and fitted joinery through drawing and practical making, mostly in timber and stone. Our own collections sit alongside projects for individual homes, with an emphasis on material character and careful construction.</p>
  <div class="lean">
    <article><h3>Material first</h3><p>Birch ply with its edges on show, and marble and travertine from offcuts and slab ends.</p></article>
    <article><h3>Drawn, then made</h3><p>We draw each piece and each fitted job before anything is cut, and you approve the drawing.</p></article>
    <article><h3>Fitted or ready to hang</h3><p>We fit in Melbourne and Sydney, or send desks assembled with a wall kit.</p></article>
  </div>
</section>''')

FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc7MnwizTIW0Q_13vIvpms6R6lZ_-Ck2HII9b9VLusu6eLbDg/viewform?usp=pp_url&amp;entry.839337160='
STONES = ['Arabescato', 'Carrara', 'Nero Portoro', 'Rosso Levanto', 'Travertine', 'Crema']


def opts(values, unsure='Not sure yet'):
    return '<option value="">' + unsure + '</option>' + ''.join(f'<option>{v}</option>' for v in values)


enquire = f'''<section id="enquire" class="routes-band warm" aria-labelledby="enquire-title">
  <h2 id="enquire-title">Have something in mind?</h2>
  <p class="routes-lead">Tell us what you're interested in. You don't need to have the details worked out, and you can skip any question.</p>
  <form class="brief" id="brief" data-brief-form hidden>
    <fieldset class="brief-kind"><legend>What are you interested in?</legend>
      <label><input type="radio" name="kind" value="timber"> Timber furniture</label>
      <label><input type="radio" name="kind" value="stone"> Stone furniture or objects</label>
      <label><input type="radio" name="kind" value="joinery"> Custom joinery</label>
      <label><input type="radio" name="kind" value="general"> Something else</label>
    </fieldset>
    <div class="brief-step" data-kind="timber" hidden>
      <label>Which piece?<select name="timber_piece">{opts(['Foldaway Office desk', 'Floating Bedside', 'Low Sideboard', 'Cross Coffee Table', 'Hall Bench'])}</select></label>
      <p class="brief-desk" hidden>The Foldaway Office has its own enquiry, with sizes, finishes and prices. <a class="text-link" href="foldaway-office.html#configure">Start a desk enquiry</a></p>
      <label>Approximate size, if you know it<input name="timber_size" autocomplete="off" placeholder="For example, 1.8 m wide"></label>
      <label>Top<select name="timber_top">{opts(['Birch ply', 'Stone top'])}</select></label>
      <label>Suburb or city<input name="timber_where" autocomplete="address-level2"></label>
    </div>
    <div class="brief-step" data-kind="stone" hidden>
      <label>Which piece?<select name="stone_piece">{opts(['Cross Table', 'Ledge Mirror', 'Fluted Podium', 'Stack Candle Holder', 'Offcut Series: tray or board', 'Offcut Series: bookends', 'Offcut Series: plinth or riser', 'Offcut Series: candle or incense holder', 'Offcut Series: pen tray and card stand', 'Offcut Series: side table'])}</select></label>
      <label>Stone or colour you like<select name="stone_stone">{opts(STONES)}</select></label>
      <label>Approximate size, if it matters<input name="stone_size" autocomplete="off"></label>
      <label>How many?<input name="stone_qty" inputmode="numeric" autocomplete="off"></label>
      <label>Suburb or city<input name="stone_where" autocomplete="address-level2"></label>
    </div>
    <div class="brief-step" data-kind="joinery" hidden>
      <label>What kind of project?<select name="joinery_type">{opts(['A study or workspace', 'Shelving and storage', 'Living room joinery', 'A piece of bespoke furniture', 'Stone details and features', 'Something else'])}</select></label>
      <label>Approximate size, if you know it<input name="joinery_size" autocomplete="off" placeholder="For example a 2.4 m wall"></label>
      <label>Materials<select name="joinery_material">{opts(['Timber', 'Stone', 'Timber and stone'])}</select></label>
      <label>Indicative budget, if you have one<input name="joinery_budget" autocomplete="off"></label>
      <label>Suburb<input name="joinery_where" autocomplete="address-level2"></label>
    </div>
    <div class="brief-step" data-kind="general" hidden>
      <label>Suburb or city<input name="general_where" autocomplete="address-level2"></label>
    </div>
    <p class="brief-go" hidden><a class="button" data-brief-link target="_blank" rel="noopener" href="{FORM}General+enquiry+from+the+website">Continue to the enquiry form</a><span class="note">Opens our enquiry form in a new tab with your answers filled in. Add anything else there, then send it.</span></p>
  </form>
  <ul class="routes four" data-brief-fallback>
    <li><h3>Timber furniture</h3><p>The Foldaway Office or a piece from the Ply Collection.</p><a class="text-link" href="foldaway-office.html#configure">Start a desk enquiry</a><p class="note"><a class="text-link" data-ply target="_blank" rel="noopener" href="{FORM}Ply+Collection+enquiry">Ask about a ply piece</a></p><p class="note"><a class="text-link" data-enquire href="https://forms.gle/fJ7GCY5B9RoqRQf9A">Or go straight to the desk form</a> <span data-summary></span></p></li>
    <li><h3>Stone furniture or objects</h3><p>A piece from the Stone Collection or the Offcut Series.</p><a class="text-link" data-stone target="_blank" rel="noopener" href="{FORM}Stone+Collection+enquiry">Ask about a stone piece</a></li>
    <li><h3>Custom joinery</h3><p>Fitted joinery designed around your space.</p><a class="text-link" data-brief target="_blank" rel="noopener" href="{FORM}Commission+enquiry:+fitted+joinery">Tell us about your project</a></li>
    <li><h3>Something else</h3><p>Not sure where it fits? Tell us anyway.</p><a class="text-link" data-other target="_blank" rel="noopener" href="{FORM}General+enquiry+from+the+website">Send us a note</a></li>
  </ul>
</section>'''
t = re.sub(r'<section id="enquire".*?</section>', lambda m: enquire, t, flags=re.S)
wr('index.html', t)

# ---- 4. Custom joinery: services and the first real case study ----
t = rd('commissions.html')
grid = re.search(r'(<section id="what".*?<div class="[^"]*">)(.*?)(</div>\s*</section>)', t, re.S)
services = '''
    <article><h3>Home studies and workspaces</h3><p>A fold-down desk, shelves and storage built into a wall or alcove.</p></article>
    <article><h3>Shelving and storage</h3><p>Shelving, cupboards and under-stair storage drawn to the space you have.</p></article>
    <article><h3>Living room joinery</h3><p>Media walls, window seats and built-in cabinets.</p></article>
    <article><h3>Bespoke furniture</h3><p>A one-off piece made to measure, in the same way as our collections.</p></article>
    <article><h3>Stone details and features</h3><p>A stone top, shelf or panel from offcuts, set into timber joinery. <span class="tbc" data-placeholder="structures-scope">We'll talk through what's possible once we have your brief.</span></p></article>
  '''
t = t.replace(grid.group(0), grid.group(1) + services + grid.group(3))
case = '''
<section id="case-study" class="section case-study" aria-labelledby="case-title">
  <p class="eyebrow">Project</p>
  <h2 id="case-title">A fitted workspace in birch ply.</h2>
  <div class="case-grid">
    <figure class="case-main"><img src="assets/foldaway/room-view.webp" width="1536" height="1152" loading="lazy" decoding="async" alt="The fitted workspace in the room: open shelves and a fold-down desk on one wall"><span class="tag prov">Completed project</span></figure>
    <div class="case-text">
      <p>A wall of birch plywood joinery with a fold-down desk at its centre. Open shelves sit either side, with drawers below and a pull-out shelf for the printer, so the whole workspace closes away into the wall.</p>
      <dl class="case-spec"><dt>Material</dt><dd>Birch plywood, edges left showing</dd><dt>Elements</dt><dd>Fold-down desk, open shelves, drawers, pull-out printer shelf</dd><dt>Made</dt><dd>In our Melbourne workshop, fitted on site</dd></dl>
    </div>
    <figure><img src="assets/foldaway/desk-front.webp" width="1536" height="1152" loading="lazy" decoding="async" alt="From the front: the desk open, with shelves and drawers either side"><span class="tag prov">Completed project</span></figure>
    <figure><img src="assets/foldaway/joinery-side.webp" width="1152" height="1536" loading="lazy" decoding="async" alt="From the side: open shelves and the pull-out printer shelf"><span class="tag prov">Completed project</span></figure>
  </div>
</section>
'''
t = t.replace('<section id="process"', case.lstrip('\n') + '<section id="process"', 1)
wr('commissions.html', t)

# ---- 5. Share images for the collection pages that had none ----
for f, img in [('ply-collection.html', 'assets/ply/collection-01.webp'), ('stone-collection.html', 'assets/stone/collection-01.webp'),
               ('offcut-series.html', 'assets/offcut/offcut-hero.webp'), ('timber.html', 'assets/ply/collection-01.webp'),
               ('stone.html', 'assets/stone/collection-01.webp')]:
    t = rd(f)
    if 'property="og:image"' in t:
        t = re.sub(r'(property="og:image" content=")[^"]*', lambda m: m.group(1) + BASE + img, t)
    else:
        t = t.replace('<meta name="theme-color"', f'<meta property="og:image" content="{BASE}{img}"><meta name="theme-color"', 1)
    wr(f, t)

# ---- 6. Menu: show where you are ----
CURRENT = {'timber.html': 'timber.html', 'ply-collection.html': 'timber.html', 'foldaway-office.html': 'timber.html', 'made-to-measure.html': 'timber.html',
           'fs02-100.html': 'timber.html', 'fs02-120.html': 'timber.html', 'fs02-160.html': 'timber.html',
           'stone.html': 'stone.html', 'stone-collection.html': 'stone.html', 'offcut-series.html': 'stone.html', 'commissions.html': 'commissions.html'}
for f, href in CURRENT.items():
    t = rd(f)
    nav = re.search(r'<nav id="navigation">.*?</nav>', t).group(0)
    t = t.replace(nav, nav.replace(f'<a href="{href}">', f'<a href="{href}" aria-current="page">', 1))
    wr(f, t)

# ---- 7. Desk enquiry: sent prices beside the fitted ones, from the same approved source ----
import json
prices = json.loads(rd('tools/prices.json'))['models']
sent = {m: {f: v['sent'] for f, v in fin.items()} for m, fin in prices.items()}
t = rd('foldaway-office.html')
t = t.replace('</script></main>', '</script><script type="application/json" id="fs-prices-sent">' + json.dumps(sent) + '</script></main>', 1)
assert 'fs-prices-sent' in t
wr('foldaway-office.html', t)
print('done')
