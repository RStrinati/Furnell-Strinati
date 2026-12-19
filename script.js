// Furnell Strinati public site. No build step, no dependencies.

// ---- Enquiry selections (pure functions, also used by test/site.test.mjs) ----
const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc7MnwizTIW0Q_13vIvpms6R6lZ_-Ck2HII9b9VLusu6eLbDg/viewform';
const FORM_COMMENTS = 'entry.839337160'; // the form's optional "Comments" question
const CONFIGURATIONS = {
  desk: 'Desk only',
  storage: 'Desk with storage',
  wall: 'Integrated wall',
  unsure: 'Not sure yet',
};
const FINISHES = {
  oak: ['Natural oak', 'A warm grain for long cabinet fronts and open shelves.'],
  moss: ['Moss green', 'A softened green that brings a little of the outside in. Pair with warm timber and simple, understated hardware.'],
  clay: ['Terracotta', 'An earthy, sun-warmed colour with plenty of personality. Use it inside a shelving recess or behind open display shelves.'],
  chalk: ['Chalk', 'A soft neutral that lets light and texture do the talking. Consider warm timber details for a little contrast.'],
  ink: ['Ink blue', 'Deep, calm and quietly confident. A rich colour direction to explore alongside pale timber and natural finishes.'],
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
  if (s.finish) lines.push('Finish direction: ' + FINISHES[s.finish][0] + ' (final choice from a physical board)');
  if (s.width || s.height)
    lines.push('Approximate wall space: ' + (s.width ? s.width + ' mm wide' : 'width unknown') + ' x ' + (s.height ? s.height + ' mm high' : 'height unknown'));
  if (s.equipment.length) lines.push('Equipment to house: ' + s.equipment.map((e) => EQUIPMENT[e]).join(', '));
  if (c.source || c.campaign)
    lines.push('Found us via: ' + [c.source, c.medium].filter(Boolean).join(' / ') + (c.campaign ? ' · campaign ' + c.campaign : '') + (c.content ? ' · ad ' + c.content : ''));
  lines.push('More about my space:', '');
  return lines.join('\n');
}

function enquiryURL(input, campaign) {
  const params = new URLSearchParams({ usp: 'pp_url' });
  params.set(FORM_COMMENTS, enquiryComments(input, campaign));
  return FORM_URL + '?' + params.toString();
}

// The body sent to Studio by the site's own form. Comments read exactly as they
// would in the Google Form, so Studio's intake treats both the same way.
function enquiryPayload(fields, input, campaign) {
  const f = fields || {};
  const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  return {
    name: text(f.name, 80),
    email: text(f.email, 120),
    phone: text(f.phone, 30),
    suburb: text(f.suburb, 60),
    comments: (enquiryComments(input, campaign) + text(f.message, 1500).replace(SKIP_WORDS, '')).trim(),
    website: text(f.website, 100),
    token: text(f.token, 2048),
  };
}

// The site's own form is on only when both the Studio address and the spam-check key are set.
function onsiteSettings(endpoint, sitekey) {
  const e = String(endpoint || '').trim(), k = String(sitekey || '').trim();
  return /^https:\/\/[a-z0-9.-]+\.workers\.dev\/enquire$/.test(e) && /^[0-9A-Za-z_-]{10,}$/.test(k) ? { endpoint: e, sitekey: k } : null;
}

if (typeof module !== 'undefined') module.exports = { cleanSelection, cleanCampaign, enquiryComments, enquiryURL, enquiryPayload, onsiteSettings, CONFIGURATIONS, FINISHES, CITIES, FORM_URL };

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
      if (name === 'enquiry_sent') window.fbq('track', 'Lead', props);
      else if (name === 'enquiry_start') window.fbq('track', 'Contact', props);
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

  // The site's own enquiry form, when Studio's address and the spam-check key are set.
  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content;
  const onsite = onsiteSettings(meta('fs-enquiry'), meta('fs-turnstile'));
  const contact = document.getElementById('contact');

  // Enquiry links: every [data-enquire] link opens the form with the saved selections.
  function refreshEnquiryLinks() {
    const s = load();
    document.querySelectorAll('a[data-enquire]').forEach((a) => {
      if (onsite && !contact) { a.href = 'foldaway-office.html#configure'; a.removeAttribute('target'); }
      else a.href = enquiryURL(s, campaign);
    });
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
    if (s.configuration) form.querySelector(`[name=configuration][value=${s.configuration}]`).checked = true;
    if (s.finish) form.finish.value = s.finish;
    if (s.city && form.elements.city) form.elements.city.value = s.city;
    if (s.width) form.width.value = s.width;
    if (s.height) form.height.value = s.height;
    s.equipment.forEach((e) => { form.querySelector(`[name=equipment][value=${e}]`).checked = true; });
    form.addEventListener('change', (event) => {
      const data = new FormData(form);
      const next = save({
        configuration: data.get('configuration'),
        finish: data.get('finish'),
        width: data.get('width'),
        height: data.get('height'),
        equipment: data.getAll('equipment'),
        city: data.get('city'),
      });
      if (event.target.name === 'finish' && next.finish) showFinish(next.finish, true);
      refreshEnquiryLinks();
    });
    form.addEventListener('submit', (event) => event.preventDefault());
    if (onsite && contact) {
      contact.hidden = false;
      form.querySelectorAll('[data-form-link]').forEach((el) => { el.hidden = true; });
      const status = document.getElementById('form-status');
      const button = document.getElementById('send-enquiry');
      let widget = null;
      const say = (text, error) => { status.textContent = text; status.classList.toggle('error', !!error); };
      window.fsTurnstileReady = () => {
        widget = window.turnstile.render('#turnstile', { sitekey: onsite.sitekey, theme: 'dark', action: 'enquiry' });
      };
      const tag = document.createElement('script');
      tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=fsTurnstileReady';
      tag.async = true;
      document.head.appendChild(tag);
      form.addEventListener('submit', async () => {
        const data = new FormData(form);
        const required = ['name', 'email', 'suburb'].filter((n) => !String(data.get(n) || '').trim());
        if (required.length || !form.elements.email.checkValidity()) {
          say('Please add your ' + (required.length ? required.join(', ') : 'email') + '.', true);
          form.elements[required[0] || 'email'].focus();
          return;
        }
        const token = widget !== null && window.turnstile ? window.turnstile.getResponse(widget) : '';
        if (!token) { say('Please wait for the spam check to finish, then send again.', true); return; }
        const body = enquiryPayload({ name: data.get('name'), email: data.get('email'), phone: data.get('phone'), suburb: data.get('suburb'), message: data.get('message'), website: data.get('website'), token }, load(), campaign);
        button.disabled = true;
        say('Sending…');
        try {
          const r = await fetch(onsite.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          const result = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(result.error || 'Something went wrong.');
          const s = load();
          track('enquiry_sent', { product: 'Foldaway Office', configuration: s.configuration || 'none', city: s.city || 'none' }, 'sent');
          contact.hidden = true;
          const thanks = document.getElementById('sent');
          thanks.hidden = false;
          thanks.focus();
        } catch (err) {
          say(err.message + ' You can also use our Google Form.', true);
          form.querySelectorAll('[data-form-link]').forEach((el) => { el.hidden = false; });
          if (widget !== null && window.turnstile) window.turnstile.reset(widget);
        } finally {
          button.disabled = false;
        }
      });
    }
  }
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
