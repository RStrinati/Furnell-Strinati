// Furnell Strinati public site. No build step, no dependencies.

// ---- Enquiry selections (pure functions, also used by test/site.test.mjs) ----
const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc7MnwizTIW0Q_13vIvpms6R6lZ_-Ck2HII9b9VLusu6eLbDg/viewform';
const FORM_COMMENTS = 'entry.839337160'; // the form's optional "Comments" question
// Ready-to-order models: fixed widths, made the same way every time, fitted or sent.
const MODELS = { m100: 1000, m120: 1200, m160: 1600 };
const DELIVERY = { fitted: 'Fitted by Furnell Strinati', sent: 'Sent assembled, ready to hang' };
const CONFIGURATIONS = {
  m100: 'F/S 02 · 100 (ready to order)',
  m120: 'F/S 02 · 120 (ready to order)',
  m160: 'F/S 02 · 160 (ready to order)',
  desk: 'Desk only',
  storage: 'Desk with storage',
  wall: 'Integrated wall',
  unsure: 'Not sure yet',
};
const FINISHES = {
  ply: ['Birch plywood', 'Birch plywood with a natural oil finish.'],
  white: ['White melamine', 'White melamine with white edging.'],
  oak: ['Oak board', 'Oak board with oak edging.'],
  mdf: ['Painted MDF', 'Painted MDF in your colour.'],
};
const EQUIPMENT = { monitor: 'monitor', laptop: 'laptop', printer: 'printer', other: 'other equipment' };
const CITIES = { melbourne: 'Melbourne', sydney: 'Sydney' };
// Words that make Studio's intake skip a response; never let them into the Comments box.
const SKIP_WORDS = /\b(test|dummy|sample|testing)\b/gi;

// Keep only values the site offers; sizes are whole millimetres within a plausible wall range.
function cleanSelection(input) {
  const s = input || {};
  const mm = (v) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 300 && n <= 6000 ? n : null;
  };
  return {
    product: 'Foldaway Office',
    configuration: CONFIGURATIONS[s.configuration] ? s.configuration : null,
    finish: FINISHES[s.finish] ? s.finish : null,
    width: mm(s.width),
    height: mm(s.height),
    equipment: Array.isArray(s.equipment) ? [...new Set(s.equipment.filter((e) => EQUIPMENT[e]))] : [],
    city: CITIES[s.city] ? s.city : null,
    // Sydney has one fulfilment option, even when a Melbourne preference was saved.
    delivery: s.city === 'sydney' ? 'sent' : (DELIVERY[s.delivery] ? s.delivery : null),
  };
}

// Where a visitor came from, read from an ad link's utm_ tags. Short, lower-case,
// letters, digits, dots, dashes and underscores only, so nothing personal or odd reaches the form.
function cleanCampaign(input) {
  const c = input || {};
  const tag = (v) => {
    const t = String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(SKIP_WORDS, '').replace(/-{2,}/g, '-').replace(/^[-._]+|[-._]+$/g, '').slice(0, 40);
    return t || null;
  };
  return { source: tag(c.source), medium: tag(c.medium), campaign: tag(c.campaign), content: tag(c.content) };
}

// The text placed in the form's Comments box. Studio's intake files any comment
// mentioning "desk" or "office" as a workdesk job, and ignores responses containing
// test/dummy/sample/testing, so those words must never appear here.
function enquiryComments(input, campaign) {
  const s = cleanSelection(input);
  const c = cleanCampaign(campaign);
  const lines = ['Foldaway Office enquiry from the website'];
  if (s.city) lines.push('City: ' + CITIES[s.city]);
  if (s.configuration) lines.push('Configuration: ' + CONFIGURATIONS[s.configuration]);
  if (s.delivery) lines.push('Delivery: ' + DELIVERY[s.delivery]);
  if (s.finish) lines.push('Finish: ' + FINISHES[s.finish][0]);
  if (s.width || s.height)
    lines.push('Approximate wall space: ' + (s.width ? s.width + ' mm wide' : 'width unknown') + ' x ' + (s.height ? s.height + ' mm high' : 'height unknown'));
  if (s.equipment.length) lines.push('Equipment to house: ' + s.equipment.map((e) => EQUIPMENT[e]).join(', '));
  if (c.source || c.campaign)
    lines.push('Found us via: ' + [c.source, c.medium].filter(Boolean).join(' / ') + (c.campaign ? ' · campaign ' + c.campaign : '') + (c.content ? ' · ad ' + c.content : ''));
  lines.push('More about my space:', '');
  return lines.join('\n');
}

// The homepage enquiry step: one comment per category, starting with a prefix Studio's
// intake already knows. Labels avoid "desk" and "office" so non-desk enquiries never file
// as a workdesk job; visitors' own words go in the form itself, as with the desk enquiry.
const BRIEF_PREFIX = { timber: 'Ply Collection enquiry', stone: 'Stone Collection enquiry', offcut: 'Offcut Series enquiry', joinery: 'Commission enquiry: fitted joinery', general: 'General enquiry from the website' };
const BRIEF_FIELDS = {
  timber: [['timber_piece', 'Piece'], ['timber_size', 'Approximate size'], ['timber_top', 'Top'], ['timber_where', 'Location']],
  stone: [['stone_piece', 'Piece'], ['stone_stone', 'Stone'], ['stone_size', 'Approximate size'], ['stone_qty', 'Quantity'], ['stone_where', 'Location']],
  joinery: [['joinery_type', 'Project'], ['joinery_size', 'Approximate size'], ['joinery_material', 'Materials'], ['joinery_budget', 'Indicative budget'], ['joinery_where', 'Suburb']],
  general: [['general_where', 'Location']],
};
function briefComments(kind, answers, campaign) {
  const a = answers || {};
  if (!BRIEF_FIELDS[kind]) kind = 'general';
  const clean = (v) => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').replace(SKIP_WORDS, '').replace(/\b(desk|office)s?\b/gi, 'workspace').replace(/\s{2,}/g, ' ').trim().slice(0, 120);
  const piece = clean(a.stone_piece);
  const prefix = kind === 'stone' && /^Offcut Series/.test(piece) ? BRIEF_PREFIX.offcut : BRIEF_PREFIX[kind];
  const lines = [prefix];
  for (const [key, label] of BRIEF_FIELDS[kind]) {
    const v = clean(a[key]);
    if (v) lines.push(label + ': ' + v);
  }
  const c = cleanCampaign(campaign);
  if (c.source || c.campaign)
    lines.push('Found us via: ' + [c.source, c.medium].filter(Boolean).join(' / ') + (c.campaign ? ' · campaign ' + c.campaign : '') + (c.content ? ' · ad ' + c.content : ''));
  lines.push('More about my project:', '');
  return lines.join('\n');
}
function briefURL(kind, answers, campaign) {
  const params = new URLSearchParams({ usp: 'pp_url' });
  params.set(FORM_COMMENTS, briefComments(kind, answers, campaign));
  return FORM_URL + '?' + params.toString();
}

function enquiryURL(input, campaign) {
  const params = new URLSearchParams({ usp: 'pp_url' });
  params.set(FORM_COMMENTS, enquiryComments(input, campaign));
  return FORM_URL + '?' + params.toString();
}

// ---- Plan your wall: an indicative front elevation drawn from the customer's choices ----
// Millimetres in, SVG out. Wall-hung unit, closed, with the open desktop dashed at desk height.
function wallDrawing(input) {
  const s = cleanSelection(input);
  const model = MODELS[s.configuration];
  const U = model || Math.min(2800, Math.max(1600, s.width || 2400));
  const wallH = Math.min(3200, Math.max(2300, s.height || 2600));
  const kind = s.configuration || 'unsure';
  const full = kind === 'wall';
  const single = kind === 'desk' || !!model;
  const deskW = single ? U : Math.min(1200, U - 400);
  const pad = model ? 560 - U / 4 : 260, W = U + pad * 2, H = wallH + 420;
  const x0 = pad, floor = wallH + 120;
  const y = (mm) => floor - mm; // height above the floor to SVG y
  const out = [];
  const rect = (x, top, w, h, cls) => out.push(`<rect class="${cls}" x="${x}" y="${y(top)}" width="${w}" height="${h}"/>`);
  const line = (x1, h1, x2, h2, cls) => out.push(`<line class="${cls}" x1="${x1}" y1="${y(h1)}" x2="${x2}" y2="${y(h2)}"/>`);
  line(pad / 2, 0, W - pad / 2, 0, 'floor');
  line(pad / 2, wallH, W - pad / 2, wallH, 'ceiling');
  const deskX = x0 + (U - deskW) / 2;
  // The desk, closed: a wall-hung box whose front folds down to the dashed desktop.
  const boxTop = model ? 1470 : 1900, deskAt = model ? 750 : 730;
  rect(deskX, boxTop, deskW, boxTop - (deskAt + 10), 'unit');
  line(deskX + deskW / 2 - 70, boxTop - 40, deskX + deskW / 2 + 70, boxTop - 40, 'handle');
  line(deskX - 40, deskAt, deskX + deskW + 40, deskAt, 'open');
  if (!single) {
    const side = (U - deskW) / 2, lo = full ? 0 : 300, top = full ? 2300 : 1900;
    const xr = x0 + U - side;
    rect(x0, top, side, top - lo, 'unit');
    rect(xr, top, side, top - lo, 'unit');
    // Left: shelves. Right: drawers low down, shelves above.
    for (let h = lo + 360; h < top - 150; h += 360) line(x0, h, x0 + side, h, 'shelf');
    const drawers = [lo + 260, lo + 520, lo + 780];
    drawers.forEach((h) => line(xr, h, xr + side, h, 'shelf'));
    drawers.forEach((h) => line(xr + side / 2 - 50, h - 130, xr + side / 2 + 50, h - 130, 'handle'));
    for (let h = lo + 1140; h < top - 150; h += 360) line(xr, h, xr + side, h, 'shelf');
    if (full) {
      rect(deskX, 2300, deskW, 400, 'unit');
      rect(deskX, 600, deskW, 600, 'unit');
      line(deskX + deskW / 2, 0, deskX + deskW / 2, 600, 'shelf');
    }
  }
  const dy = -150;
  line(x0, dy, x0 + U, dy, 'dim');
  line(x0, dy - 50, x0, dy + 50, 'dim');
  line(x0 + U, dy - 50, x0 + U, dy + 50, 'dim');
  out.push(`<text class="label" x="${x0 + U / 2}" y="${y(dy) + 110}" text-anchor="middle">${U} mm</text>`);
  const title = `Indicative front view: ${CONFIGURATIONS[kind]}, ${U} mm wide`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -60 ${W} ${H + 60}" role="img" aria-label="${title}"><title>${title}</title>${out.join('')}</svg>`;
}

if (typeof module !== 'undefined') module.exports = { MODELS, DELIVERY, wallDrawing, cleanSelection, cleanCampaign, enquiryComments, enquiryURL, briefComments, briefURL, CONFIGURATIONS, FINISHES, CITIES, FORM_URL };

// ---- Browser behaviour ----
if (typeof document !== 'undefined') {
  const STORE = 'fs-enquiry';
  const load = () => {
    try { return cleanSelection(JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { return cleanSelection({}); }
  };
  const save = (patch) => {
    const next = cleanSelection({ ...load(), ...patch });
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private mode: selections last for this page only */ }
    return next;
  };

  // Ad attribution. The first ad link a visitor arrives from is kept for 30 days and
  // added to the enquiry's Comments, so each lead shows which city and ad it came from.
  // ?city=melbourne or ?city=sydney on an ad link preselects the city.
  const CAMPAIGN = 'fs-campaign';
  const DAYS_30 = 30 * 24 * 60 * 60 * 1000;
  const query = new URLSearchParams(location.search);
  const loadCampaign = () => {
    try {
      const v = JSON.parse(localStorage.getItem(CAMPAIGN) || 'null');
      return v && Date.now() - v.at < DAYS_30 ? cleanCampaign(v) : cleanCampaign({});
    } catch { return cleanCampaign({}); }
  };
  let campaign = loadCampaign();
  const arriving = cleanCampaign({ source: query.get('utm_source'), medium: query.get('utm_medium'), campaign: query.get('utm_campaign'), content: query.get('utm_content') });
  if (!campaign.source && !campaign.campaign && (arriving.source || arriving.campaign)) {
    campaign = arriving;
    try { localStorage.setItem(CAMPAIGN, JSON.stringify({ ...arriving, at: Date.now() })); } catch { /* keep for this page only */ }
  }
  if (CITIES[query.get('city')]) save({ city: query.get('city') });
  if (MODELS[query.get('model')]) save({ configuration: query.get('model') });
  if (['desk', 'storage', 'wall'].includes(query.get('config'))) save({ configuration: query.get('config') });
  document.querySelectorAll('[data-city-label]').forEach((el) => {
    const city = load().city;
    if (city) { el.textContent = ' · ' + CITIES[city]; el.hidden = false; }
  });

  // Meta Pixel, off until a pixel ID is put in <meta name="fs-meta-pixel" content="…">.
  const pixel = document.querySelector('meta[name="fs-meta-pixel"]')?.content.trim();
  if (pixel && /^\d{10,20}$/.test(pixel) && typeof window.fbq !== 'function') {
    const f = (window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); });
    if (!window._fbq) window._fbq = f;
    f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
    const tag = document.createElement('script');
    tag.async = true; tag.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(tag);
    window.fbq('init', pixel);
    window.fbq('track', 'PageView');
  }

  // Measurement. No analytics provider is installed; if one is added later (Plausible or
  // gtag), these events reach it. Only product choices are sent, never form contents.
  const sent = new Set();
  function track(name, props = {}, once = name) {
    const key = name + '|' + once;
    if (sent.has(key)) return;
    sent.add(key);
    if (typeof window.plausible === 'function') window.plausible(name, { props });
    else if (typeof window.gtag === 'function') window.gtag('event', name, props);
    if (typeof window.fbq === 'function') {
      // Opening the enquiry form is the closest signal to a lead: Google Forms does not report submissions.
      if (name === 'enquiry_start') window.fbq('track', 'Contact', props);
      else if (name === 'product_view') window.fbq('track', 'ViewContent', props);
      else window.fbq('trackCustom', name, props);
    }
    document.dispatchEvent(new CustomEvent('fs:track', { detail: { name, props } }));
  }
  if (document.body.dataset.product) track('product_view', { product: document.body.dataset.product });

  // Menu
  const menu = document.querySelector('.menu'), nav = document.querySelector('nav');
  if (menu && nav) {
    menu.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      menu.setAttribute('aria-expanded', String(open));
      menu.textContent = open ? 'Close' : 'Menu';
    });
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
      menu.textContent = 'Menu';
    }));
  }

  // Enquiry links: every [data-enquire] link opens the form with the saved selections.
  function refreshEnquiryLinks() {
    const s = load();
    document.querySelectorAll('a[data-enquire]').forEach((a) => { a.href = enquiryURL(s, campaign); });
    document.querySelectorAll('[data-summary]').forEach((el) => {
      const parts = [s.city && CITIES[s.city], s.configuration && CONFIGURATIONS[s.configuration], s.finish && FINISHES[s.finish][0],
        (s.width || s.height) && `${s.width || '?'} × ${s.height || '?'} mm`].filter(Boolean);
      el.textContent = parts.length ? 'Your selections: ' + parts.join(' · ') + '.' : '';
    });
  }
  document.querySelectorAll('a[data-enquire]').forEach((a) => a.addEventListener('click', () => {
    const s = load();
    track('enquiry_start', { product: 'Foldaway Office', configuration: s.configuration || 'none', finish: s.finish || 'none', city: s.city || 'none' }, JSON.stringify(s));
    const done = document.getElementById('handoff');
    if (done) { done.hidden = false; }
  }));

  // Finish palette
  const sample = document.getElementById('sample');
  function showFinish(key, announce) {
    if (announce) track('finish_select', { finish: key }, key);
    const button = document.querySelector(`.swatch[data-finish="${key}"]`);
    if (!button || !sample) return;
    document.querySelectorAll('.swatch').forEach((b) => {
      b.classList.toggle('selected', b === button);
      b.setAttribute('aria-pressed', String(b === button));
    });
    sample.className = 'sample ' + key;
    document.getElementById('finish-name').textContent = FINISHES[key][0];
    document.getElementById('finish-description').textContent = FINISHES[key][1];
  }
  document.querySelectorAll('.swatch').forEach((button) => button.addEventListener('click', () => {
    save({ finish: button.dataset.finish });
    showFinish(button.dataset.finish, true);
    refreshEnquiryLinks();
  }));

  // Configuration form on the product page
  const form = document.getElementById('configure-form');
  if (form) {
    const s = load();
    const pick = s.configuration && form.querySelector(`[name=configuration][value=${s.configuration}]`);
    if (pick) pick.checked = true;
    if (s.finish && form.elements.finish) form.elements.finish.value = s.finish;
    if (s.city && form.elements.city) form.elements.city.value = s.city;
    if (s.delivery && form.elements.delivery) form.elements.delivery.value = s.delivery;
    if (s.width && form.elements.width) form.elements.width.value = s.width;
    if (s.height && form.elements.height) form.elements.height.value = s.height;
    s.equipment.forEach((e) => { const box = form.querySelector(`[name=equipment][value=${e}]`); if (box) box.checked = true; });
    // Fitting is offered in Melbourne only: in Sydney the desk is sent ready to hang.
    const fitOnlyMelbourne = () => {
      const city = form.elements.city, delivery = form.elements.delivery;
      const fitted = delivery && delivery.querySelector && delivery.querySelector('option[value=fitted]');
      if (!city || !fitted) return;
      const sydney = city.value === 'sydney';
      fitted.disabled = sydney;
      const unsure = delivery.querySelector('option[value=""]');
      if (unsure) unsure.disabled = sydney;
      if (sydney) {
        delivery.value = 'sent';
        save({ city: 'sydney', delivery: 'sent' });
      }
    };
    fitOnlyMelbourne();
    form.addEventListener('change', (event) => {
      fitOnlyMelbourne();
      const data = new FormData(form);
      const next = save({
        configuration: data.get('configuration'),
        finish: data.get('finish'),
        width: data.get('width'),
        height: data.get('height'),
        equipment: form.querySelector('[name=equipment]') ? data.getAll('equipment') : load().equipment,
        city: data.get('city'),
        delivery: data.get('delivery'),
      });
      if (event.target.name === 'finish' && next.finish) showFinish(next.finish, true);
      refreshEnquiryLinks();
    });
    form.addEventListener('submit', (event) => event.preventDefault());
  }
  const priceTag = document.getElementById('fs-prices');
  let PRICE_DATA = {}, SENT_DATA = {};
  try { if (priceTag) PRICE_DATA = JSON.parse(priceTag.textContent); } catch (e) {}
  try { const sentTag = document.getElementById('fs-prices-sent'); if (sentTag) SENT_DATA = JSON.parse(sentTag.textContent); } catch (e) {}
  const drawing = document.getElementById('wall-drawing');
  const caption = document.getElementById('plan-caption');
  const wallSize = document.getElementById('wall-size');
  function redraw() {
    const s = load();
    const model = MODELS[s.configuration] && s.configuration.slice(1);
    if (wallSize) wallSize.hidden = !!model;
    if (!drawing) return;
    if (model) {
      const finish = s.finish && s.finish !== 'ply' ? '-' + s.finish : '';
      drawing.innerHTML = `<img src="assets/desks/fs02-${model}${finish}.webp" width="1000" height="1000" alt="F/S 02 · ${model} in ${FINISHES[s.finish || 'ply'][0].toLowerCase()}, open">`;
      const sentPrice = s.delivery === 'sent' && SENT_DATA[model] && SENT_DATA[model][s.finish || 'ply'];
      const price = s.delivery === 'sent' ? sentPrice : (PRICE_DATA[model] && PRICE_DATA[model][s.finish || 'ply']);
      const how = s.delivery === 'sent' ? ' sent ready to hang, before freight, including GST' : ' fitted, including GST';
      const cost = price ? (s.finish ? ': ' : ': from ') + '$' + price.toLocaleString('en-AU') + how : '';
      if (caption) caption.textContent = 'F/S 02 · ' + model + ' in ' + FINISHES[s.finish || 'ply'][0].toLowerCase() + ', open' + cost + '. Colours are indicative.';
    } else if (!s.configuration) {
      // Nothing chosen yet: show the middle size, not a made-to-measure wall.
      drawing.innerHTML = '<img src="assets/desks/fs02-120.webp" width="1000" height="1000" alt="F/S 02 · 120 in birch plywood, open">';
      if (caption) caption.textContent = 'Choose a desk above to see it here. Shown: the F/S 02 · 120, open.';
    } else {
      drawing.innerHTML = wallDrawing(s);
      if (caption) caption.textContent = 'Indicative front view, closed. The dashed line is the desktop when open. A made-to-measure design is drawn from the site measure.';
    }
  }
  if (form) form.addEventListener('change', redraw);
  redraw();
  // Desk pages: open and closed pictures.
  const mainImage = document.getElementById('desk-main');
  document.querySelectorAll('[data-image]').forEach((b) => b.addEventListener('click', () => {
    if (!mainImage || !/^assets\/desks\/fs02-\d{3}(-closed)?(-field)?\.webp$/.test(b.dataset.image)) return;
    mainImage.src = b.dataset.image;
    mainImage.alt = b.dataset.alt || '';
    document.querySelectorAll('[data-image]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
  }));

  // 3D views of the ready-to-order models, loaded only when asked for.
  const viewer = document.getElementById('viewer');
  if (viewer) {
    const stage = document.getElementById('viewer-stage');
    const states = viewer.querySelectorAll('[data-state]');
    let stop = null, ref = null, state = 'open', opener = null, finish = '';
    const finishSelect = document.getElementById('viewer-finish');
    if (finishSelect) finishSelect.addEventListener('change', () => {
      finish = /^(WHITE|OAK|MDF)$/.test(finishSelect.value) ? finishSelect.value : '';
      track('model_finish', { finish: finish || 'PLY' }, (ref || '') + finish);
      if (ref) show();
    });
    let seq = 0;
    async function show() {
      const mine = ++seq;
      if (stop) { stop(); stop = null; }
      stage.textContent = 'Loading the 3D model…';
      states.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.state === state)));
      try {
        const { showModel } = await import('./assets/model3d.js');
        const done = await showModel(stage, `assets/models/${ref}${finish ? '-' + finish : ''}${state === 'closed' ? '-closed' : ''}.glb`);
        if (mine !== seq) { if (done) done(); return; }
        stop = done;
      } catch (err) {
        if (mine !== seq) return;
        stage.textContent = "The 3D view couldn't load on this device. The sizes are on the cards above." + (query.has('debug') ? ' (' + (err && err.message) + ')' : '');
      }
    }
    document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
      if (!/^FS02-(100|120|160)$/.test(b.dataset.view)) return;
      ref = b.dataset.view; state = 'open'; opener = b;
      document.getElementById('viewer-title').textContent = 'F/S 02 · ' + ref.slice(5);
      viewer.hidden = false;
      viewer.scrollIntoView({ block: 'nearest' });
      track('model_3d', { model: ref }, ref);
      show();
    }));
    states.forEach((b) => b.addEventListener('click', () => { if (state !== b.dataset.state) { state = b.dataset.state; show(); } }));
    document.getElementById('viewer-close').addEventListener('click', () => {
      if (stop) { stop(); stop = null; }
      viewer.hidden = true;
      if (opener) opener.focus();
    });
  }

  // "Ask about this model" buttons choose the model in the enquiry builder.
  document.querySelectorAll('[data-model]').forEach((a) => a.addEventListener('click', () => {
    const key = a.dataset.model;
    if (!MODELS[key]) return;
    save({ configuration: key });
    const radio = form && form.querySelector(`[name=configuration][value=${key}]`);
    if (radio) radio.checked = true;
    track('model_select', { model: key }, key);
    redraw();
    refreshEnquiryLinks();
  }));
  const saved = load();
  if (saved.finish) showFinish(saved.finish, false);
  refreshEnquiryLinks();

  // Galleries: swipe (native scroll snap), buttons, arrow keys, Home/End.
  document.querySelectorAll('.foldaway-carousel').forEach((carousel) => {
    const gallery = carousel.querySelector('.foldaway-gallery');
    const controls = carousel.querySelector('.foldaway-controls');
    const status = controls.querySelector('.foldaway-status');
    const count = gallery.children.length;
    const current = () => Math.max(0, Math.min(Math.round(gallery.scrollLeft / gallery.clientWidth), count - 1));
    const show = (i) => gallery.scrollTo({ left: ((i + count) % count) * gallery.clientWidth });
    const update = () => {
      const text = `${current() + 1} of ${count}`;
      if (status.textContent !== text) status.textContent = text;
    };
    controls.querySelector('[data-step="-1"]').addEventListener('click', () => show(current() - 1));
    controls.querySelector('[data-step="1"]').addEventListener('click', () => show(current() + 1));
    gallery.addEventListener('scroll', update, { passive: true });
    gallery.addEventListener('keydown', (event) => {
      const target = { ArrowLeft: current() - 1, ArrowRight: current() + 1, Home: 0, End: count - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      show(target);
    });
    update();
    controls.hidden = false;
  });
}

// Extra views of a piece open in a lightbox instead of a bare image file.
// Without JavaScript the thumbnails still link to the full-size image.
if (typeof document !== "undefined") {
  const groups = [...document.querySelectorAll(".thumbs")].map((g) => [...g.querySelectorAll("a.thumb")]).filter((g) => g.length);
  if (groups.length && typeof HTMLDialogElement === "function") {
    const box = document.createElement("dialog");
    box.className = "lightbox";
    box.setAttribute("aria-label", "Larger view");
    box.innerHTML = '<img alt=""><div class="lb-bar"><button type="button" data-lb="-1">Previous</button><span class="lb-caption" aria-live="polite"></span><button type="button" data-lb="1">Next</button><button type="button" data-lb="close">Close</button></div>';
    document.body.append(box);
    const img = box.querySelector("img"), cap = box.querySelector(".lb-caption");
    let group = [], index = 0, opener = null;
    const show = (i) => {
      index = (i + group.length) % group.length;
      const a = group[index];
      const alt = a.querySelector("img")?.alt || "";
      img.src = a.href; img.alt = alt;
      cap.textContent = alt + (group.length > 1 ? ` (${index + 1} of ${group.length})` : "");
    };
    box.querySelectorAll("[data-lb]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.lb === "close") box.close(); else show(index + Number(b.dataset.lb));
    }));
    box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); show(index - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(index + 1); }
    });
    box.addEventListener("close", () => { if (opener) opener.focus(); });
    for (const g of groups) g.forEach((a, i) => a.addEventListener("click", (e) => {
      e.preventDefault();
      group = g; opener = a;
      box.querySelectorAll('[data-lb="-1"],[data-lb="1"]').forEach((b) => (b.hidden = g.length < 2));
      show(i);
      box.showModal();
      box.querySelector('[data-lb="close"]').focus();
    }));
  }

  // Homepage enquiry step: show only the questions for the chosen category,
  // then open the existing form with the answers in its Comments box.
  const brief = document.querySelector("[data-brief-form]");
  if (brief) {
    const link = brief.querySelector("[data-brief-link]");
    const go = brief.querySelector(".brief-go");
    const deskNote = brief.querySelector(".brief-desk");
    const campaign = (() => {
      try {
        const v = JSON.parse(localStorage.getItem("fs-campaign") || "null");
        return v && Date.now() - v.at < 30 * 24 * 60 * 60 * 1000 ? v : {};
      } catch (e) { return {}; }
    })();
    const update = () => {
      const data = new FormData(brief);
      const kind = data.get("kind");
      brief.querySelectorAll(".brief-step").forEach((s) => (s.hidden = s.dataset.kind !== kind));
      const desk = kind === "timber" && data.get("timber_piece") === "Foldaway Office desk";
      if (deskNote) deskNote.hidden = !desk;
      go.hidden = !kind || desk;
      if (kind && !desk) link.href = briefURL(kind, Object.fromEntries(data.entries()), campaign);
    };
    brief.addEventListener("change", update);
    brief.addEventListener("input", update);
    brief.addEventListener("submit", (e) => e.preventDefault());
    brief.hidden = false;
    const fallback = document.querySelector("[data-brief-fallback]");
    if (fallback) fallback.classList.add("after-brief");
    update();
  }
}
