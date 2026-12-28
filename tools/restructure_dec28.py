"""One-off restructure from Rico's design review (28 Dec): Timber, Stone, Custom Joinery, Studio.

Run once from the repo root. Kept for the record of what changed.
"""
import re

FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc7MnwizTIW0Q_13vIvpms6R6lZ_-Ck2HII9b9VLusu6eLbDg/viewform?usp=pp_url&amp;entry.839337160='
PAGES = ['index.html', 'commissions.html', 'foldaway-office.html', 'made-to-measure.html', 'fs02-100.html', 'fs02-120.html',
         'fs02-160.html', 'offcut-series.html', 'stone-collection.html', 'ply-collection.html']


def rd(f):
    return open(f, encoding='utf-8').read()


def wr(f, t):
    open(f, 'w', encoding='utf-8').write(t)


def sub1(t, a, b, f=''):
    assert t.count(a) >= 1, (f, a[:80])
    return t.replace(a, b)


# ---- 1. Navigation and footer on every page -------------------------------------------
OLD_NAV = '<a href="foldaway-office.html#desks">Furniture</a><a href="offcut-series.html">Objects</a><a href="commissions.html">Commissions</a>'
NEW_NAV = '<a href="timber.html">Timber</a><a href="stone.html">Stone</a><a href="commissions.html">Custom Joinery</a>'
for f in PAGES:
    t = rd(f)
    t = sub1(t, OLD_NAV, NEW_NAV, f)
    t = t.replace('style.css?v=fs19', 'style.css?v=fs20').replace('design.css?v=fs3', 'design.css?v=fs4').replace('script.js?v=fs15', 'script.js?v=fs16')
    t = t.replace('Furniture, objects and joinery in timber and stone<br>Made in Melbourne.', 'Furniture, objects and custom joinery in timber and stone<br>Designed and made in Melbourne.')
    wr(f, t)

# ---- 2. Product pages: name above the image, specification folds away, units on sizes --------
SIZES = {
    '900 diameter, 400 high': '900 mm diameter, 400 mm high',
    'Mirror 700 diameter. Ledge 660 x 140 x 70.': 'Mirror 700 mm diameter. Ledge 660 × 140 × 70 mm.',
    'Tall 300 x 300 x 900. Low 400 x 400 x 450.': 'Tall 300 × 300 × 900 mm. Low 400 × 400 × 450 mm.',
    'Tall 100 diameter, 80 high. Low 150 diameter, 40 high.': 'Tall 100 mm diameter, 80 mm high. Low 150 mm diameter, 40 mm high.',
    '450 wide, 300 deep, 180 high. Made to your width.': '450 × 300 × 180 mm (wide, deep, high). Made to your width.',
    '1800 wide, 450 deep, 600 high. 900 to 2200 wide, two to six doors.': '1800 × 450 × 600 mm (wide, deep, high). 900 to 2200 mm wide, with two to six doors.',
    '1100 x 600, 380 high, or round 900. 700 to 1600 long.': '1100 × 600 mm, 380 mm high, or 900 mm round. 700 to 1600 mm long.',
    '1200 long, 380 deep, 450 seat height. 800 to 2000 long.': '1200 × 380 mm, with a 450 mm seat height. 800 to 2000 mm long.',
    'Ply, or 20 thick stone.': 'Ply, or 20 mm stone.',
    'Ply, or 30 thick stone.': 'Ply, or 30 mm stone.',
}
for f in ['stone-collection.html', 'ply-collection.html', 'offcut-series.html']:
    t = rd(f)
    for a, b in SIZES.items():
        t = t.replace(f'<dd>{a}', f'<dd><span class="tbc" data-placeholder="piece-size">{b}</span>') if a[:4] != 'Ply,' else \
            t.replace(a, f'<span class="tbc" data-placeholder="piece-size">{b}</span>')
    # The piece's number, name and kind sit above its image.
    def lift(m):
        art = m.group(0)
        head = ''
        for pat in [r'\s*<p class="piece-no">.*?</p>', r'\s*<h3>.*?</h3>', r'\s*<p class="kind">.*?</p>']:
            mm = re.search(pat, art, re.S)
            if mm:
                head += mm.group(0)
                art = art.replace(mm.group(0), '', 1)
        return re.sub(r'(<article[^>]*>)', lambda a: a.group(1) + '<div class="piece-head">' + head + '\n      </div>', art, count=1)
    t = re.sub(r'<article class="piece[^"]*"[^>]*>.*?</article>', lift, t, flags=re.S)
    t = re.sub(r'(<dl class="piece-spec">.*?</dl>)', r'<details class="spec"><summary>Specification</summary>\1</details>', t, flags=re.S)
    for a, b in [('The pieces.', 'Explore the collection.'), ('Birch ply, made lean.', 'Designed around the material.'),
                 ('Premium stone, made lean.', 'Natural stone, thoughtfully used.'), ('<h3>Cut on the CNC</h3>', '<h3>Precision-cut, carefully assembled</h3>')]:
        t = t.replace(a, b)
    t = t.replace('<p class="eyebrow"><a href="./">Furnell Strinati</a> / ', '<p class="eyebrow">')
    wr(f, t)

for f, crumb in [('stone-collection.html', 'Objects / Stone Collection'), ('offcut-series.html', 'Objects / Offcut Series'), ('ply-collection.html', 'Furniture / Ply Collection')]:
    t = rd(f)
    new = {'stone-collection.html': '<a href="stone.html">Stone</a> / Stone Collection', 'offcut-series.html': '<a href="stone.html">Stone</a> / Offcut Series',
           'ply-collection.html': '<a href="timber.html">Timber</a> / Ply Collection'}[f]
    t = sub1(t, crumb, new, f)
    wr(f, t)

# ---- 3. Foldaway Office: drop the comparison with overseas desks ---------------------------------
t = rd('foldaway-office.html')
s = t.index('<section id="fitted"'); e = t.index('</section>', s) + len('</section>')
t = t[:s] + t[e:].lstrip('\n')
t = t.replace('<p class="eyebrow">Furnell Strinati / Foldaway Office', '<p class="eyebrow"><a href="timber.html">Timber</a> / Foldaway Office')
wr('foldaway-office.html', t)

# ---- 4. Custom joinery page -------------------------------------------------------------------
t = rd('commissions.html')
for a, b in [
    ('<title>Commissions: fitted joinery in timber and stone — Furnell Strinati</title>', '<title>Custom joinery in timber and stone — Furnell Strinati</title>'),
    ('content="Commissions: fitted joinery in timber and stone — Furnell Strinati"', 'content="Custom joinery in timber and stone — Furnell Strinati"'),
    ('<p class="eyebrow">Commissions</p><h1>Made for<br>your home.</h1><p class="lead">Smaller fitted joinery jobs, drawn for your space in timber, stone or both.</p>',
     '<p class="eyebrow">Custom Joinery</p><h1>Custom joinery.<br>Made for your space.</h1><p class="lead">From a simple shelving unit to a fitted home office, we design and make joinery around your space, needs and budget, in timber, stone or both.</p>'),
    ('Every commission starts as a drawing of your space for you to approve.', 'We bring the same attention to detail to fitted joinery as to our own collections. Every job starts as a drawing of your space for you to approve.'),
    ('<h3>Brief</h3><p>Tell us about your space. A photo and rough measurements are enough.</p>', '<h3>Tell us about your space</h3><p>A few photos, rough measurements and an idea of what you need.</p>'),
    ('<h3>Design</h3><p>We meet, agree the brief and draw the joinery for you to approve.</p>', '<h3>Consultation and indicative quote</h3><p>We talk through what you need, the materials and your budget, and give you an indicative quote.</p>'),
    ('<h3>Quote</h3><p>You get an indicative quote, then a written quotation once the design is set.</p>', '<h3>Design and quotation</h3><p>We draw the design for you to approve, then confirm the scope and price in a written quotation.</p>'),
    ('<h3>Make and fit</h3><p>We make it in our Melbourne workshop and fit it in your home.</p>', '<h3>Making and fitting</h3><p>We make it in our Melbourne workshop and fit it as agreed.</p>'),
    ('<h2>Tell us about<br>your space.</h2>', '<h2>Tell us about<br>your project.</h2>'),
]:
    t = sub1(t, a, b, 'commissions')
t = t.replace('>Start a brief</a>', '>Tell us about your project</a>')
t = t.replace('<p class="eyebrow">Commissions</p>', '<p class="eyebrow">Custom Joinery</p>')
wr('commissions.html', t)

# ---- 5. Homepage: an editorial page, not the whole catalogue ---------------------------------------------
t = rd('index.html')
items = {href: html for html, href in re.findall(r'(<a class="item" href="([^"]+)">.*?</a>)', t, re.S)}
pick = ['foldaway-office.html#desks', 'ply-collection.html#floating-bedside', 'stone-collection.html#cross-table', 'stone-collection.html#fluted-podium']
selected = ''.join(items[k] for k in pick)

enquire = f'''<section id="enquire" class="routes-band warm" aria-labelledby="enquire-title">
  <h2 id="enquire-title">Have something in mind?</h2>
  <p class="routes-lead">Tell us what you're interested in. You don't need to have the details worked out.</p>
  <ul class="routes four">
    <li><h3>Timber furniture</h3><p>The Foldaway Office or a piece from the Ply Collection.</p><a class="text-link" href="foldaway-office.html#configure">Start a desk enquiry</a><p class="note"><a class="text-link" data-ply target="_blank" rel="noopener" href="{FORM}Ply+Collection+enquiry">Ask about a ply piece</a></p><p class="note"><a class="text-link" data-enquire href="https://forms.gle/fJ7GCY5B9RoqRQf9A">Or go straight to the desk form</a> <span data-summary></span></p></li>
    <li><h3>Stone furniture or objects</h3><p>A piece from the Stone Collection or the Offcut Series.</p><a class="text-link" data-stone target="_blank" rel="noopener" href="{FORM}Stone+Collection+enquiry">Ask about a stone piece</a></li>
    <li><h3>Custom joinery</h3><p>Fitted joinery designed around your space.</p><a class="text-link" data-brief target="_blank" rel="noopener" href="{FORM}Commission+enquiry:+fitted+joinery">Tell us about your project</a></li>
    <li><h3>Something else</h3><p>Not sure where it fits? Tell us anyway.</p><a class="text-link" data-other target="_blank" rel="noopener" href="{FORM}General+enquiry+from+the+website">Send us a note</a></li>
  </ul>
</section>'''

main = f'''<main id="main">
<section class="home-line" aria-labelledby="home-title">
  <h1 id="home-title">Furniture, objects and bespoke joinery. Designed and made in Melbourne.</h1>
</section>
<ul class="triptych" aria-label="What we make">
  <li><a class="offer panel" href="timber.html"><span class="panel-image"><img src="assets/ply/collection-01.webp?v=p1" width="1600" height="1000" fetchpriority="high" alt="The Ply Collection in birch ply: sideboard, bedside, coffee table and hall bench"></span><span class="panel-name">Timber</span><span class="panel-line">The Foldaway Office and furniture in birch ply</span></a></li>
  <li><a class="offer panel" href="stone.html"><span class="panel-image"><img src="assets/stone/collection-01.webp?v=s1" width="1600" height="1000" alt="The Stone Collection: table, mirror, podiums and candle holders"></span><span class="panel-name">Stone</span><span class="panel-line">Furniture and objects in marble and travertine</span></a></li>
  <li><a class="offer panel" href="commissions.html"><span class="panel-image"><img src="assets/foldaway/joinery-side.webp" width="1152" height="1536" alt="Installed plywood joinery with open shelves and a pull-out printer shelf"><span class="tag">Actual installation</span></span><span class="panel-name">Custom Joinery</span><span class="panel-line">Designed around your space</span></a></li>
</ul>

<section id="objects" class="collection selected" aria-labelledby="collection-title">
  <div class="collection-top"><h2 id="collection-title">Selected pieces</h2><p><a class="text-link" href="timber.html">All timber</a> <a class="text-link" href="stone.html">All stone</a></p></div>
  <div class="items four">{selected}</div>
  <p class="collection-note">Desk prices include GST and are confirmed in writing once we have checked your wall.</p>
</section>

<section id="studio" class="studio warm" aria-labelledby="studio-title">
  <h2 id="studio-title">Designed with making in mind.</h2>
  <p class="studio-lead">Furnell Strinati is an independent design and making studio in Melbourne, run by two partners who trained in architecture. We work across furniture, objects and fitted joinery, mostly in timber and stone.</p>
  <p class="studio-lead">We develop our own collections alongside projects for individual homes. Every piece starts as a drawing, and we work out the making as carefully as the design.</p>
  <div class="lean">
    <article><h3>Material first</h3><p>Birch ply with its edges on show, and marble and travertine from offcuts and slab ends.</p></article>
    <article><h3>Drawn, then made</h3><p>We draw each piece and each fitted job before anything is cut, and you approve the drawing.</p></article>
    <article><h3>Fitted or ready to hang</h3><p>We fit in Melbourne and Sydney, or send desks assembled with a wall kit.</p></article>
  </div>
</section>

{enquire}</main>'''
t = re.sub(r'<main id="main">.*</main>', lambda m: main, t, flags=re.S)
desc = 'Furnell Strinati is a Melbourne design and making studio: furniture in timber, furniture and objects in stone, and custom joinery designed around your space.'
t = re.sub(r'(name="description" content=")[^"]*', lambda m: m.group(1) + desc, t)
t = re.sub(r'(property="og:description" content=")[^"]*', lambda m: m.group(1) + desc, t)
t = t.replace('<title>Furnell Strinati — furniture, objects and joinery in timber and stone, Melbourne</title>', '<title>Furnell Strinati — furniture, objects and custom joinery, Melbourne</title>')
wr('index.html', t)


# ---- 6. Two series pages: Timber and Stone ------------------------------------------------------------
def hub(name, title, desc, crumb, h1, lead, groups, enquire_html):
    base = rd('index.html')
    head = base[:base.index('<main id="main">')]
    foot = base[base.index('</main>') + len('</main>'):]
    head = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', head)
    for k in ['name="description" content="', 'property="og:description" content="']:
        head = re.sub('(' + re.escape(k) + ')[^"]*', lambda m: m.group(1) + desc, head)
    head = re.sub(r'(property="og:title" content=")[^"]*', lambda m: m.group(1) + title, head)
    head = re.sub(r'(rel="canonical" href="[^"]*/)"', lambda m: m.group(1) + name + '"', head)
    head = re.sub(r'(property="og:url" content="[^"]*/)"', lambda m: m.group(1) + name + '"', head)
    body = f'''<main id="main">
<section class="series-intro" aria-labelledby="series-title">
  <p class="eyebrow">{crumb}</p>
  <h1 id="series-title">{h1}</h1>
  {lead}
</section>
'''
    for gid, gtitle, gtext, link, link_text, keys in groups:
        cards = ''.join(ITEMS[k] for k in keys)
        body += f'''
<section id="{gid}" class="collection series-group" aria-labelledby="{gid}-title">
  <div class="collection-top"><h2 id="{gid}-title">{gtitle}</h2><p><a class="text-link" href="{link}">{link_text}</a></p></div>
  <p class="group-lead">{gtext}</p>
  <div class="items four">{cards}</div>
</section>
'''
    body += enquire_html + '</main>'
    wr(name, head + body + foot)


# Cards for every piece, taken from the old homepage collection grid.
old = rd('/tmp/index-before.html')
ITEMS = {}
for html, href in re.findall(r'(<a class="item" href="([^"]+)">.*?</a>)', old, re.S):
    ITEMS[href] = html
# The Offcut Series cards all link to #pieces; give each its own key by name.
for html in re.findall(r'<a class="item" href="offcut-series.html#pieces">.*?</a>', old, re.S):
    n = re.search(r'No\. (0\d)', html).group(1)
    ITEMS['offcut-' + n] = html

def band(title, lead, routes):
    lis = ''.join(f'<li><h3>{h}</h3><p>{p}</p>{a}</li>' for h, p, a in routes)
    return f'''
<section id="enquire" class="routes-band warm" aria-labelledby="enquire-title">
  <h2 id="enquire-title">{title}</h2>
  <p class="routes-lead">{lead}</p>
  <ul class="routes">{lis}</ul>
</section>'''

hub('timber.html', 'Timber Series — Furnell Strinati', 'Furniture in timber by Furnell Strinati: the F/S 02 Foldaway Office and the Ply Collection in birch ply, with optional stone tops. Designed and made in Melbourne.',
    'Timber Series', 'Timber Series.',
    '<p class="lead">Furniture designed around the way we live. Made in birch ply with the edges left showing and the details worked out, with selected pieces made to your size, finish and material.</p>\n  <p class="lead">Designed and made in Melbourne, with optional natural stone tops.</p>',
    [('desk', 'Foldaway Office', 'A desk that folds flat to the wall when work is done. Three set sizes, or made to measure.', 'foldaway-office.html', 'See the Foldaway Office',
      ['foldaway-office.html#desks']),
     ('ply', 'Ply Collection', 'A bedside, a sideboard, a coffee table and a hall bench, each one available with a stone top.', 'ply-collection.html', 'See the Ply Collection',
      ['ply-collection.html#floating-bedside', 'ply-collection.html#low-sideboard', 'ply-collection.html#cross-coffee-table', 'ply-collection.html#hall-bench'])],
    band('Ask about a timber piece', 'Tell us which piece and the size you have in mind.', [
        ('A desk', 'Pick a size and finish for a Foldaway Office.', '<a class="text-link" href="foldaway-office.html#configure">Start a desk enquiry</a>'),
        ('A ply piece', 'A bedside, sideboard, coffee table or bench.', f'<a class="text-link" data-ply target="_blank" rel="noopener" href="{FORM}Ply+Collection+enquiry">Ask about a ply piece</a>'),
        ('Something larger', 'Furniture built into your home.', '<a class="text-link" href="commissions.html">See custom joinery</a>')]))

hub('stone.html', 'Stone Series — Furnell Strinati', 'Furniture and objects in marble and travertine by Furnell Strinati, made from offcuts and slab ends wherever we can. Designed and made in Melbourne.',
    'Stone Series', 'Stone Series.',
    '<p class="lead">An exploration of material, geometry and form. Furniture and objects in marble and travertine, made from offcuts and slab ends wherever we can.</p>\n  <p class="lead">The character of each stone shapes the design, so every piece is a little different.</p>',
    [('stone-furniture', 'Stone furniture', 'Tables, a mirror and podiums, built from slab so they look solid without the weight of a block.', 'stone-collection.html', 'See the Stone Collection',
      ['stone-collection.html#cross-table', 'stone-collection.html#ledge-mirror', 'stone-collection.html#fluted-podium', 'offcut-06']),
     ('offcut', 'Offcut Series', 'Working with what remains. Small pieces made in batches from surplus stone, each one following the size, colour and veining of the stone we have.', 'offcut-series.html', 'See the Offcut Series',
      ['offcut-01', 'offcut-02', 'offcut-03', 'offcut-04', 'offcut-05', 'stone-collection.html#stack-candle-holder'])],
    band('Ask about a stone piece', "Tell us which piece and the stone you like, and we'll tell you what we have.", [
        ('Stone furniture', 'The Cross Table, Ledge Mirror or Fluted Podium.', f'<a class="text-link" data-stone target="_blank" rel="noopener" href="{FORM}Stone+Collection+enquiry">Ask about a stone piece</a>'),
        ('Offcut Series', 'Trays, bookends, plinths and candle holders.', f'<a class="text-link" data-offcut target="_blank" rel="noopener" href="{FORM}Offcut+Series+enquiry">Ask about an offcut piece</a>'),
        ('Stone in joinery', 'A stone top, shelf or panel in fitted joinery.', '<a class="text-link" href="commissions.html">See custom joinery</a>')]))
print('done')
