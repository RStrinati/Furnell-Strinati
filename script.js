const finishes={oak:['Natural oak','A warm grain for long cabinet fronts and open shelves.'],moss:['Moss green','A softened green that brings a little of the outside in. Pair with warm timber and simple, understated hardware.'],clay:['Terracotta','An earthy, sun-warmed colour with plenty of personality. Use it inside a shelving recess or behind open display shelves.'],chalk:['Chalk','A soft neutral that lets light and texture do the talking. Consider warm timber details for a little contrast.'],ink:['Ink blue','Deep, calm and quietly confident. A rich colour direction to explore alongside pale timber and natural finishes.']};
let selected='oak';
function showFinish(finish){selected=finish;document.querySelectorAll('.swatch').forEach(b=>{const on=b.dataset.finish===finish;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))});document.getElementById('sample').className='sample '+finish;document.getElementById('finish-name').textContent=finishes[finish][0];document.getElementById('finish-description').textContent=finishes[finish][1]}
document.querySelectorAll('.swatch').forEach(button=>button.addEventListener('click',()=>{showFinish(button.dataset.finish);setBrief('finish',button.dataset.finish)}));
const menu=document.querySelector('.menu'),nav=document.querySelector('nav');menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.textContent=open?'Close':'Menu'});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.textContent='Menu'}));

const gallery = document.getElementById('foldaway-gallery');
const slideCount = gallery.children.length;
const controls = document.querySelector('.foldaway-controls');
const previous = controls.querySelector('[data-step="-1"]');
const next = controls.querySelector('[data-step="1"]');
const status = controls.querySelector('.foldaway-status');

function currentSlide() {
  const index = Math.round(gallery.scrollLeft / gallery.clientWidth);
  return Math.max(0, Math.min(index, slideCount - 1));
}

function showSlide(index) {
  const wrappedIndex = (index + slideCount) % slideCount;
  gallery.scrollTo({ left: wrappedIndex * gallery.clientWidth });
}

function updateGalleryStatus() {
  const label = `${currentSlide() + 1} of ${slideCount}`;
  if (status.textContent !== label) status.textContent = label;
}

previous.addEventListener('click', () => showSlide(currentSlide() - 1));
next.addEventListener('click', () => showSlide(currentSlide() + 1));
gallery.addEventListener('scroll', updateGalleryStatus, { passive: true });
gallery.addEventListener('keydown', event => {
  const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!offset) return;
  event.preventDefault();
  showSlide(currentSlide() + offset);
});
updateGalleryStatus();
controls.hidden = false;

// Enquiry brief: a short product selection carried into the Google Form.
// Product wording deliberately contains the keywords Studio intake reads
// (desk/office, media/entertainment). Never add "sample" or "test": intake skips those rows.
const products = {
  foldaway: 'Foldaway Office (custom workdesk)',
  media: 'Media wall (entertainment unit)',
  stair: 'Under-stair storage',
  shelving: 'Built-in shelving or study',
  other: 'Something else',
};
const sizes = { small: 'under 1.5 m', medium: '1.5 to 3 m', large: 'over 3 m', unknown: 'not measured yet' };
const brief = document.getElementById('brief');
const briefText = document.getElementById('brief-text');
const submit = document.getElementById('brief-submit');
const briefStatus = document.getElementById('brief-status');
const formUrl = submit.href;

function setBrief(name, value) {
  const input = brief.querySelector(`input[name="${name}"][value="${value}"]`);
  if (input) { input.checked = true; updateBrief(); }
}

function briefLines() {
  const value = name => brief.querySelector(`input[name="${name}"]:checked`)?.value;
  const product = value('product');
  if (!product) return null;
  const finish = value('finish');
  return [
    'Website brief: ' + products[product],
    'Finish: ' + (finish && finishes[finish] ? finishes[finish][0] : 'not sure yet'),
    'Approximate width: ' + sizes[value('size') || 'unknown'],
  ];
}

function updateBrief() {
  const lines = briefLines();
  brief.classList.toggle('ready', Boolean(lines));
  briefText.textContent = lines ? lines.join('\n') : 'Choose what you’d like us to make.';
  const prefill = submit.dataset.prefill;
  submit.href = lines && prefill.includes('BRIEF')
    ? prefill.replace('BRIEF', encodeURIComponent(lines.join('\n')))
    : formUrl;
  briefStatus.textContent = 'Opens Google Forms in a new tab.' +
    (lines && !prefill ? ' We’ll copy your brief so you can paste it into the comments.' : '');
}

brief.addEventListener('change', event => {
  if (event.target.name === 'finish' && finishes[event.target.value]) showFinish(event.target.value);
  updateBrief();
});
brief.addEventListener('submit', event => event.preventDefault());

submit.addEventListener('click', event => {
  const lines = briefLines();
  if (!lines) {
    event.preventDefault();
    briefStatus.textContent = 'Choose what you’d like us to make first, or pick “Something else”.';
    brief.querySelector('input[name="product"]').focus();
    return;
  }
  if (submit.dataset.prefill) return;
  navigator.clipboard?.writeText(lines.join('\n')).then(
    () => { briefStatus.textContent = 'Brief copied. Paste it into the comments box of the enquiry form.'; },
    () => { briefStatus.textContent = 'Copy the brief above into the comments box of the enquiry form.'; },
  );
});

document.querySelectorAll('a[data-product]').forEach(link =>
  link.addEventListener('click', () => setBrief('product', link.dataset.product)));
document.querySelectorAll('a[data-keep-finish]').forEach(link =>
  link.addEventListener('click', () => setBrief('finish', selected)));

brief.hidden = false;
updateBrief();
