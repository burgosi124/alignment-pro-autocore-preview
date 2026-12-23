// Alignment Pro 2 — Autocore version behaviours. No dependencies beyond the vendored Lenis.

const html = document.documentElement;
const lang = html.lang === 'es' ? 'es' : 'en';
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const T = {
  en: {
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    openUntil: (t) => `Open now, until ${t}`,
    closedOpens: (d, t) => `Closed now. Opens ${d} at ${t}`,
    today: 'today', tomorrow: 'tomorrow',
  },
  es: {
    days: ['el domingo', 'el lunes', 'el martes', 'el miércoles', 'el jueves', 'el viernes', 'el sábado'],
    openUntil: (t) => `Abierto ahora, hasta las ${t}`,
    closedOpens: (d, t) => `Cerrado ahora. Abre ${d} a las ${t}`,
    today: 'hoy', tomorrow: 'mañana',
  },
}[lang];

// ---- open / closed status, on the shop's own wall clock ----
const fmt = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = ((h + 11) % 12) + 1;
  return (m ? `${h12}:${String(m).padStart(2, '0')}` : `${h12}`) + (h >= 12 ? ' PM' : ' AM');
};
function localNow(tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { y: +get('year'), mo: +get('month'), d: +get('day'), wd, min: +get('hour') * 60 + +get('minute') };
}
const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const md = (mo, d) => `${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function statusFor(data) {
  const now = localNow(data.tz);
  const dayHours = (wd) => data.hours.find((h) => h.days.includes(wd));
  const isClosedDate = (offset) => {
    const dt = new Date(Date.UTC(now.y, now.mo - 1, now.d + offset));
    return data.closed.includes(md(dt.getUTCMonth() + 1, dt.getUTCDate()));
  };
  const today = dayHours(now.wd);
  if (today && !isClosedDate(0) && now.min >= toMin(today.open) && now.min < toMin(today.close)) {
    return { open: true, text: T.openUntil(fmt(today.close)), wd: now.wd };
  }
  for (let off = 0; off < 14; off++) {
    const wd = (now.wd + off) % 7;
    const h = dayHours(wd);
    if (!h || isClosedDate(off)) continue;
    if (off === 0 && now.min >= toMin(h.open)) continue;
    const day = off === 0 ? T.today : off === 1 ? T.tomorrow : T.days[wd];
    return { open: false, text: T.closedOpens(day, fmt(h.open)), wd: now.wd };
  }
  return null;
}
function renderStatus() {
  document.querySelectorAll('[data-open-now]').forEach((el) => {
    let data;
    try { data = JSON.parse(el.dataset.openNow); } catch { return; }
    const s = statusFor(data);
    if (!s) return;
    el.classList.toggle('is-open', s.open);
    el.querySelector('.status__text').textContent = s.text;
    el.hidden = false;
    document.querySelectorAll('.hours tr[data-days]').forEach((tr) => {
      tr.classList.toggle('is-today', tr.dataset.days.split(',').map(Number).includes(s.wd));
    });
  });
}
renderStatus();
setInterval(renderStatus, 60_000);

// ---- remember the language the visitor picked, so first-visit detection steps aside ----
document.querySelectorAll('[data-set-lang]').forEach((a) => {
  a.addEventListener('click', () => {
    try { sessionStorage.setItem('ap2-lang', a.dataset.setLang); } catch { /* private mode: detection just runs again */ }
  });
});

// ---- mobile menu ----
const menuBtn = document.querySelector('.nav__menu');
const menu = document.getElementById('menu');
if (menuBtn && menu) {
  const label = menuBtn.querySelector('.nav__menu-label');
  const set = (open) => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    if (label) label.textContent = open ? menuBtn.dataset.close : menuBtn.dataset.open;
    menuBtn.querySelector('svg path').setAttribute('d', open ? 'M5.5 5.5l13 13M18.5 5.5l-13 13' : 'M3.5 8h17M3.5 16h17');
  };
  menuBtn.addEventListener('click', () => set(menuBtn.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') { set(false); menuBtn.focus(); }
  });
  matchMedia('(min-width: 960px)').addEventListener('change', (e) => { if (e.matches) set(false); });
}

// ---- smooth scroll (Lenis, vendored) + entrance intro ----
// Carried from the approved opus-intro build: Lenis drives the real scroll position, touch stays
// native, and without the library (or under reduced motion) the page scrolls natively.
let lenis = null;
if (!reduce.matches && typeof window.Lenis === 'function') {
  lenis = new Lenis({ lerp: 0.1 });
  const rafLoop = (time) => { lenis.raf(time); requestAnimationFrame(rafLoop); };
  requestAnimationFrame(rafLoop);
}
const navOffset = (parseFloat(getComputedStyle(html).getPropertyValue('--nav-h')) || 72) + 14;

const introEl = document.querySelector('[data-intro]');
if (introEl) {
  if (reduce.matches || html.classList.contains('intro-off')) {
    introEl.remove();
  } else {
    try { sessionStorage.setItem('ap2-intro-ac', '1'); } catch { /* storage blocked: it replays next visit */ }
    html.classList.add('intro-on');
    if (lenis) lenis.stop();
    let introDone = false;
    const endIntro = () => {
      if (introDone) return;
      introDone = true;
      introEl.classList.add('is-out');
      html.classList.remove('intro-on');
      if (lenis) lenis.start();
      setTimeout(() => introEl.remove(), 420);
    };
    setTimeout(endIntro, 1160);
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach((ev) =>
      addEventListener(ev, endIntro, { passive: true, once: true }));
  }
}

// ---- in-page links glide through Lenis; everything else scrolls instantly ----
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute('href').slice(1);
  const target = id ? document.getElementById(id) : null;
  if (!target) return;
  e.preventDefault();
  if (lenis) lenis.scrollTo(target, { offset: -navOffset });
  else target.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
  history.pushState(null, '', '#' + id);
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
});

// ---- phone action bar: hidden while the hero's or closing section's own buttons are on screen ----
const bar = document.querySelector('[data-actionbar]');
const ownActions = document.querySelectorAll('.hero__actions, .close__actions');
if (bar && ownActions.length && 'IntersectionObserver' in window) {
  const seen = new Map();
  bar.classList.add('is-away');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => seen.set(e.target, e.isIntersecting));
    const away = [...seen.values()].some(Boolean);
    bar.classList.toggle('is-away', away);
    bar.toggleAttribute('inert', away);
  });
  ownActions.forEach((el) => io.observe(el));
}

// ---- section reveals: armed here, so a script failure can never hide content ----
if ('IntersectionObserver' in window && !reduce.matches) {
  html.classList.add('rv-on');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
}

// ---- the headlight car: lights switch on as the scene enters ----
const car = document.querySelector('[data-car]');
if (car) {
  if (reduce.matches || !('IntersectionObserver' in window)) {
    car.classList.add('is-lit');
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { car.classList.add('is-lit'); io.disconnect(); } });
    }, { threshold: 0.35 });
    io.observe(car);
  }
}

// ---- service cards: a light that follows the cursor (fine pointers only) ----
if (matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('[data-card]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });
}

// ---- the one count-up price: $0 to $100 when its card scrolls into view ----
document.querySelectorAll('[data-count-up]').forEach((el) => {
  const target = Number(el.dataset.countUp);
  const run = () => {
    if (reduce.matches) { el.textContent = String(target); return; }
    const t0 = performance.now();
    const dur = 1300;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { run(); io.disconnect(); } });
    }, { threshold: 0.4 });
    io.observe(el);
  } else run();
});

// ---- review slider ----
const slider = document.querySelector('[data-slider]');
if (slider) {
  const track = slider.querySelector('.slider__track');
  const slides = [...slider.querySelectorAll('.slide')];
  const dots = [...slider.querySelectorAll('[data-dot]')];
  let i = 0;
  const go = (n) => {
    i = (n + slides.length) % slides.length;
    track.style.transform = `translateX(${-100 * i}%)`;
    dots.forEach((d, k) => {
      if (k === i) d.setAttribute('aria-current', 'true');
      else d.removeAttribute('aria-current');
    });
  };
  go(0);
  slider.querySelector('[data-prev]').addEventListener('click', () => go(i - 1));
  slider.querySelector('[data-next]').addEventListener('click', () => go(i + 1));
  dots.forEach((d, k) => d.addEventListener('click', () => go(k)));
  let startX = null;
  slider.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  slider.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 48) go(i + (dx < 0 ? 1 : -1));
    startX = null;
  });
}
