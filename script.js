const finishes={oak:['Natural oak','A warm grain for long cabinet fronts and open shelves.'],moss:['Moss green','A softened green that brings a little of the outside in. Pair with warm timber and simple, understated hardware.'],clay:['Terracotta','An earthy, sun-warmed colour with plenty of personality. Use it inside a shelving recess or behind open display shelves.'],chalk:['Chalk','A soft neutral that lets light and texture do the talking. Consider warm timber details for a little contrast.'],ink:['Ink blue','Deep, calm and quietly confident. A rich colour direction to explore alongside pale timber and natural finishes.']};
let selected='oak';
document.querySelectorAll('.swatch').forEach(button=>button.addEventListener('click',()=>{selected=button.dataset.finish;document.querySelectorAll('.swatch').forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button))});document.getElementById('sample').className='sample '+selected;document.getElementById('finish-name').textContent=finishes[selected][0];document.getElementById('finish-description').textContent=finishes[selected][1]}));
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
