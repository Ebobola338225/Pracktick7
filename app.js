// =====================================================================
// Практичні роботи №4–6: DOM, події, BOM, клієнтська маршрутизація (SPA) і стани екрана.
// Скрипт підключено в <head> з атрибутом defer: браузер завантажує його
// паралельно з розбором HTML, а виконує після побудови всього DOM-дерева,
// тому всі querySelector нижче гарантовано знаходять свої елементи.
// =====================================================================

// =====================================================================
// 0. ЧИСТІ ФУНКЦІЇ БІЗНЕС-ЛОГІКИ (ПР7)
// Приймають значення і повертають результат. Не читають DOM, не пишуть
// у localStorage і не мають побічних ефектів, тому їх перевіряє tests.js.
// =====================================================================
const REVIEW_LIMITS = Object.freeze({ nameMin: 2, nameMax: 40, textMin: 10, textMax: 300 });
const ROUTE_NAMES = Object.freeze(['catalog', 'about', 'releases', 'feedback']);
const SCREEN_STATES = Object.freeze(['loading', 'content', 'empty', 'error']);

// Українські форми множини: pluralUk(5, ['відгук', 'відгуки', 'відгуків']) → '5 відгуків'
function pluralUk(n, [one, few, many]) {
  const count = Math.abs(Math.trunc(Number(n) || 0));
  const m10 = count % 10;
  const m100 = count % 100;
  if (m10 === 1 && m100 !== 11) return `${count} ${one}`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${count} ${few}`;
  return `${count} ${many}`;
}

// Повертає '' якщо ім'я коректне, інакше текст помилки
function checkName(value) {
  if (typeof value !== 'string') return 'Вкажіть ім\'я.';
  const v = value.trim();
  if (!v) return 'Вкажіть ім\'я.';
  if (v.length < REVIEW_LIMITS.nameMin) return 'Ім\'я має містити щонайменше 2 літери.';
  if (v.length > REVIEW_LIMITS.nameMax) return `Ім'я може містити не більше ${REVIEW_LIMITS.nameMax} символів.`;
  return '';
}

function checkReviewText(value) {
  if (typeof value !== 'string') return 'Напишіть кілька слів про альбом.';
  const v = value.trim();
  if (!v) return 'Напишіть кілька слів про альбом.';
  if (v.length < REVIEW_LIMITS.textMin) return `Ще ${REVIEW_LIMITS.textMin - v.length} симв. до мінімуму в ${REVIEW_LIMITS.textMin} символів.`;
  if (v.length > REVIEW_LIMITS.textMax) return `Відгук задовгий: максимум ${REVIEW_LIMITS.textMax} символів.`;
  return '';
}

function checkRating(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 && value !== '' && value !== null ? '' : 'Оберіть оцінку від 1 до 5.';
}

function averageRating(ratings) {
  const nums = Array.isArray(ratings) ? ratings.map(Number).filter((n) => Number.isFinite(n)) : [];
  if (!nums.length) return '—';
  return (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1).replace('.', ',');
}

// Фільтр релізів: регістр не важливий, пробіли по краях ігноруються
function filterReleases(items, query) {
  if (!Array.isArray(items)) return [];
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!q) return items.slice();
  return items.filter((r) => `${r.title} ${r.artist}`.toLowerCase().includes(q));
}

const isValidRoute = (name) => typeof name === 'string' && ROUTE_NAMES.includes(name);
const isValidState = (name) => typeof name === 'string' && SCREEN_STATES.includes(name);

// 125 → '02:05'; від'ємне, NaN або не число → '00:00'
function formatDuration(totalSeconds) {
  const t = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

// ---------- Допоміжне: безпечна робота з localStorage (об'єкт window) ----------
const storage = {
  get(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватний режим */ }
  },
};

const root = document.querySelector('html');
const page = document.querySelector('.page');

// =====================================================================
// 1. ПЛЕЄР: семплер з 8 фрагментів по 10 секунд + гарячі клавіші
// =====================================================================
const SEGMENT = 10;
const audio = document.querySelector('[data-part="audio"]');
const nowTitle = document.querySelector('[data-part="now-title"]');
const rows = [...document.querySelectorAll('.tracks tr[data-track]')];
let currentTrack = 0;

const titleOf = (row) =>
  `${row.cells[row.cells.length - 4].textContent}. ${row.querySelector('.tracks__name').textContent}`;

function markCurrent(index) {
  currentTrack = index;
  rows.forEach((row, i) => {
    if (i === index) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
  nowTitle.textContent = titleOf(rows[index]);
}

function playTrack(index) {
  const i = (index + rows.length) % rows.length; // по колу: після 8-го йде 1-й
  audio.currentTime = i * SEGMENT;
  markCurrent(i);
  audio.play().catch(() => {});
}

rows.forEach((row, i) => {
  row.querySelector('.play').addEventListener('click', () => playTrack(i));
});

document.querySelector('[data-action="play-all"]').addEventListener('click', () => playTrack(0));

audio.addEventListener('timeupdate', () => {
  const index = Math.min(rows.length - 1, Math.floor(audio.currentTime / SEGMENT));
  if (index !== currentTrack) markCurrent(index);
});

audio.addEventListener('play', () => page.classList.add('is-playing'));
audio.addEventListener('pause', () => page.classList.remove('is-playing'));
audio.addEventListener('ended', () => page.classList.remove('is-playing'));

// Гарячі клавіші (подія keydown на всьому документі)
document.addEventListener('keydown', (event) => {
  if (modalIsOpen()) return; // поки відкрите модальне вікно, клавішами керує воно
  const tag = event.target.tagName;
  const typing = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'AUDIO'].includes(tag);
  if (typing || event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.code === 'Space') {
    event.preventDefault(); // інакше пробіл прокрутить сторінку
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    playTrack(currentTrack + 1);
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    playTrack(currentTrack - 1);
  }
});

// =====================================================================
// 2. ЛІЧИЛЬНИК ВПОДОБАНЬ
// =====================================================================
const BASE_LIKES = 128;
const likeBtn = document.querySelector('[data-action="like"]');
const likeCount = document.querySelector('[data-part="like-count"]');
const actionStatus = document.querySelector('[data-part="action-status"]');

function renderLike(liked) {
  likeBtn.setAttribute('aria-pressed', String(liked));
  likeCount.textContent = BASE_LIKES + (liked ? 1 : 0);
}

let liked = storage.get('polonyna:liked', false);
renderLike(liked);

likeBtn.addEventListener('click', () => {
  liked = !liked;
  renderLike(liked);
  storage.set('polonyna:liked', liked);
  actionStatus.textContent = liked ? 'Дякуємо! Ви вподобали альбом.' : 'Вподобання скасовано.';
  likeBtn.classList.remove('is-popping');
  void likeBtn.offsetWidth;           // перезапуск CSS-анімації
  likeBtn.classList.add('is-popping');
});

likeBtn.addEventListener('animationend', () => likeBtn.classList.remove('is-popping'));

// =====================================================================
// 3. ПЕРЕМИКАЧ ТЕМИ: classList.toggle + window.matchMedia + localStorage
// =====================================================================
const themeBtn = document.querySelector('[data-action="theme"]');

function applyTheme(isDark) {
  root.classList.toggle('theme-dark', isDark);
  themeBtn.setAttribute('aria-pressed', String(isDark));
  themeBtn.setAttribute('aria-label', isDark ? 'Увімкнути світлу тему' : 'Увімкнути темну тему');
}

const savedTheme = storage.get('polonyna:theme', null);
const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
applyTheme(savedTheme ? savedTheme === 'dark' : prefersDark);

themeBtn.addEventListener('click', () => {
  const isDark = root.classList.toggle('theme-dark');
  applyTheme(isDark);
  storage.set('polonyna:theme', isDark ? 'dark' : 'light');
});

// =====================================================================
// 4. МОДАЛЬНЕ ВІКНО «ПОДІЛИТИСЯ»: classList, keydown (Escape, Tab), location, navigator
// =====================================================================
const modal = document.querySelector('[data-part="share-modal"]');
const shareBtn = document.querySelector('[data-action="share"]');
const shareUrl = document.querySelector('[data-part="share-url"]');
const modalStatus = document.querySelector('[data-part="modal-status"]');
const nativeShareBtn = document.querySelector('[data-action="native-share"]');
let lastFocused = null;

const modalIsOpen = () => modal.classList.contains('is-open');
const focusables = () => [...modal.querySelectorAll('button, a[href], input')];

function openModal() {
  lastFocused = document.activeElement;
  const url = window.location.href;             // BOM: адреса поточної сторінки
  const text = '«Полонина» — Гірський туман';
  shareUrl.value = url;
  modal.querySelector('[data-share="telegram"]').href =
    `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  modal.querySelector('[data-share="facebook"]').href =
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  modal.querySelector('[data-share="x"]').href =
    `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  nativeShareBtn.classList.toggle('is-hidden', !navigator.share); // BOM: є системне меню?
  modalStatus.textContent = '';
  modal.classList.add('is-open');
  root.classList.add('has-modal');
  shareBtn.setAttribute('aria-expanded', 'true');
  shareUrl.focus();
  shareUrl.select();
}

function closeModal() {
  modal.classList.remove('is-open');
  root.classList.remove('has-modal');
  shareBtn.setAttribute('aria-expanded', 'false');
  if (lastFocused) lastFocused.focus();
}

shareBtn.addEventListener('click', openModal);

modal.querySelectorAll('[data-action="close-modal"]').forEach((el) => {
  el.addEventListener('click', closeModal);
});

modal.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeModal();
  } else if (event.key === 'Tab') {             // фокус не виходить за межі вікна
    const items = focusables().filter((el) => !el.classList.contains('is-hidden'));
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

document.querySelector('[data-action="copy-link"]').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(shareUrl.value); // BOM: буфер обміну
    modalStatus.textContent = 'Посилання скопійовано в буфер обміну.';
  } catch {
    shareUrl.focus();
    shareUrl.select();
    modalStatus.textContent = 'Браузер не дав доступу до буфера. Посилання виділено: натисніть Ctrl+C.';
  }
});

nativeShareBtn.addEventListener('click', async () => {
  try {
    await navigator.share({ title: document.title, url: shareUrl.value });
    modalStatus.textContent = 'Посилання надіслано.';
  } catch {
    modalStatus.textContent = 'Надсилання скасовано.';
  }
});

// =====================================================================
// 5. ВІДГУКИ: форма з валідацією, submit + preventDefault, input, blur, mouseover/mouseout
// =====================================================================
const form = document.querySelector('[data-part="review-form"]');
const list = document.querySelector('[data-part="reviews-list"]');
const countOut = document.querySelector('[data-part="reviews-count"]');
const avgOut = document.querySelector('[data-part="reviews-avg"]');
const textCounter = document.querySelector('[data-part="text-counter"]');
const formStatus = document.querySelector('[data-part="form-status"]');
const nameInput = form.querySelector('#review-name');
const textInput = form.querySelector('#review-text');
const stars = [...form.querySelectorAll('.rating__star')];
const MAX_TEXT = Number(textInput.getAttribute('maxlength'));

// Українські форми множини: 1 відгук, 2 відгуки, 5 відгуків
const plural = (n) => pluralUk(n, ['відгук', 'відгуки', 'відгуків']);

function updateSummary() {
  const items = [...list.querySelectorAll('.review')];
  countOut.textContent = plural(items.length);
  avgOut.textContent = averageRating(items.map((li) => li.dataset.rating));
}

// Створення вузла відгуку. Текст користувача вставляється лише через textContent,
// тому HTML-теги у відгуку відображаються як текст і не виконуються (захист від XSS).
function createReview({ id, name, rating, text, date }) {
  const li = document.createElement('li');
  li.className = 'review review--own';
  li.dataset.rating = rating;
  li.dataset.id = id;

  const article = document.createElement('article');
  article.className = 'review__card';

  const head = document.createElement('header');
  head.className = 'review__head';

  const h3 = document.createElement('h3');
  h3.className = 'review__name';
  h3.textContent = name;

  const starsP = document.createElement('p');
  starsP.className = 'review__stars';
  const starsLabel = document.createElement('span');
  starsLabel.className = 'visually-hidden';
  starsLabel.textContent = `Оцінка ${rating} з 5`;
  const starsIcons = document.createElement('span');
  starsIcons.setAttribute('aria-hidden', 'true');
  starsIcons.textContent = '★'.repeat(rating) + '☆'.repeat(5 - rating);
  starsP.append(starsLabel, starsIcons);

  const textP = document.createElement('p');
  textP.className = 'review__text';
  textP.textContent = text;

  const foot = document.createElement('p');
  foot.className = 'review__date';
  const time = document.createElement('time');
  time.dateTime = date;
  time.textContent = new Date(date).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
  foot.append(time);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'review__delete';
  del.textContent = 'Видалити';
  del.setAttribute('aria-label', `Видалити відгук від ${name}`);
  del.addEventListener('click', () => {
    // BOM: системне діалогове вікно підтвердження
    if (!window.confirm(`Видалити відгук від ${name}?`)) return;
    li.remove();
    saved = saved.filter((r) => r.id !== id);
    storage.set('polonyna:reviews', saved);
    updateSummary();
    formStatus.textContent = 'Відгук видалено.';
    nameInput.focus();
  });
  foot.append(del);

  head.append(h3, starsP);
  article.append(head, textP, foot);
  li.append(article);
  return li;
}

// Відгуки, збережені раніше в цьому браузері
let saved = storage.get('polonyna:reviews', []);
saved.forEach((r) => list.append(createReview(r)));
updateSummary();

// --- Валідація ---
function setError(key, message) {
  const box = form.querySelector(`[data-error-for="${key}"]`);
  box.textContent = message;
  const field = key === 'rating' ? form.querySelector('.rating') : form.querySelector(`#${key}`);
  field.classList.toggle('is-invalid', Boolean(message));
  if (key !== 'rating') field.setAttribute('aria-invalid', String(Boolean(message)));
}

// DOM-обгортки: беруть значення з полів, перевіряють чистою функцією, показують помилку
function validateName() {
  const message = checkName(nameInput.value);
  setError('review-name', message);
  return !message;
}

function validateText() {
  const message = checkReviewText(textInput.value);
  setError('review-text', message);
  return !message;
}

function validateRating() {
  const message = checkRating(form.querySelector('input[name="rating"]:checked')?.value ?? '');
  setError('rating', message);
  return !message;
}

// blur: перевірка, коли користувач залишає поле
nameInput.addEventListener('blur', validateName);
textInput.addEventListener('blur', validateText);

// input: лічильник символів у реальному часі і зняття помилки під час виправлення
textInput.addEventListener('input', () => {
  const len = textInput.value.length;
  textCounter.textContent = `${len} / ${MAX_TEXT}`;
  textCounter.classList.toggle('is-near-limit', len > MAX_TEXT - 30);
  if (textInput.classList.contains('is-invalid')) validateText();
});
nameInput.addEventListener('input', () => {
  if (nameInput.classList.contains('is-invalid')) validateName();
});

// --- Зірки рейтингу: mouseover / mouseout / change ---
function lightStars(value) {
  stars.forEach((star) => star.classList.toggle('is-lit', Number(star.dataset.value) <= value));
}
const checkedValue = () => Number(form.querySelector('input[name="rating"]:checked')?.value || 0);

stars.forEach((star) => {
  star.addEventListener('mouseover', () => lightStars(Number(star.dataset.value)));
  star.addEventListener('mouseout', () => lightStars(checkedValue()));
});
form.querySelectorAll('input[name="rating"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    lightStars(checkedValue());
    validateRating();
  });
});

// --- Відправка форми ---
form.addEventListener('submit', (event) => {
  event.preventDefault(); // блокуємо стандартну відправку і перезавантаження сторінки

  const okName = validateName();
  const okRating = validateRating();
  const okText = validateText();
  if (!(okName && okRating && okText)) {
    formStatus.textContent = 'Виправте позначені поля.';
    const firstBad = form.querySelector('.is-invalid');
    (firstBad.matches('fieldset') ? firstBad.querySelector('input') : firstBad).focus();
    return;
  }

  const review = {
    id: String(Date.now()),
    name: nameInput.value.trim(),
    rating: checkedValue(),
    text: textInput.value.trim(),
    date: new Date().toISOString().slice(0, 10),
  };
  saved.push(review);
  storage.set('polonyna:reviews', saved);

  const node = createReview(review);
  node.classList.add('is-new');
  list.append(node);
  updateSummary();

  form.reset();
  lightStars(0);
  textCounter.textContent = `0 / ${MAX_TEXT}`;
  formStatus.textContent = `Дякуємо, ${review.name}! Відгук додано.`;
  node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// =====================================================================
// 6. BOM: подія scroll і розмір вікна
// =====================================================================
const header = document.querySelector('.site-header');
const toTop = document.querySelector('[data-action="to-top"]');

function onScroll() {
  header.classList.toggle('is-scrolled', window.scrollY > 8);
  // На вузьких екранах кнопка «Вгору» з'являється раніше
  const threshold = window.innerWidth < 600 ? 400 : 700;
  toTop.classList.toggle('is-visible', window.scrollY > threshold);
}

window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
onScroll();

toTop.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
  document.querySelector('.brand').focus({ preventScroll: true });
});


// =====================================================================
// 7. SPA: ХЕШ-МАРШРУТИЗАЦІЯ (підхід А, подія hashchange)
// Сторінка завантажується один раз. Посилання меню змінюють лише
// фрагмент адреси (#catalog, #about, #feedback): браузер не надсилає
// новий запит за HTML, а скрипт показує потрібну секцію класом is-hidden.
// =====================================================================
const ROUTES = {
  catalog: 'Огляд',
  about: 'Про альбом',
  releases: 'Релізи',
  feedback: 'Відгуки',
};
const DEFAULT_ROUTE = 'catalog';
const views = [...document.querySelectorAll('.view')];
const navLinks = [...document.querySelectorAll('.site-nav__link')];
const viewsBox = document.querySelector('[data-part="views"]');
const routeCountOut = document.querySelector('[data-part="route-count"]');
let routeChanges = 0;
let currentRoute = null;

function routeFromHash() {
  const name = window.location.hash.slice(1);
  return isValidRoute(name) ? name : null;
}

function showRoute(route, { initial = false } = {}) {
  if (route === currentRoute) return;
  currentRoute = route;

  // Видимість секцій: лише керування класами, DOM не перезаписується
  views.forEach((view) => {
    const active = view.id === route;
    view.classList.toggle('is-hidden', !active);
    view.classList.toggle('is-entering', active && !initial);
  });

  // Активний пункт меню
  navLinks.forEach((link) => {
    const active = link.hash === `#${route}`;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  document.title = `${ROUTES[route]} — «Полонина» | Практична робота №7`;
  if (route === 'releases' && !catalogLoaded) loadReleases();

  if (!initial) {
    routeChanges += 1;
    routeCountOut.textContent = routeChanges;
    // Фокус на заголовок нового розділу: користувач клавіатури і скрінрідера чує, куди перейшов
    const heading = document.querySelector(`#${route} [tabindex="-1"]`);
    if (heading) heading.focus({ preventScroll: true });
    const top = viewsBox.getBoundingClientRect().top + window.scrollY - 96;
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
  }
}

window.addEventListener('hashchange', () => {
  const route = routeFromHash();
  if (route) {
    showRoute(route);
  } else {
    // Невідомий фрагмент: замінюємо адресу без нового запису в історії
    history.replaceState(null, '', `#${DEFAULT_ROUTE}`);
    showRoute(DEFAULT_ROUTE);
  }
});

views.forEach((view) => {
  view.addEventListener('animationend', () => view.classList.remove('is-entering'));
});

// =====================================================================
// 9. ПР6: СТАНИ ЕКРАНА «КАТАЛОГ РЕЛІЗІВ» — loading / content / empty / error
// Дані «приходять із сервера» з затримкою (window.setTimeout), тому екран
// проходить усі стани життєвого циклу. Видимість — лише через classList.
// =====================================================================
const RELEASES = [
  { id: 'vatra', title: 'Ватра', artist: 'Гірський туман', kind: 'сингл', year: 2025, alt: 'Обкладинка «Ватра»: темні гори під бордовим небом, зорі й місяць' },
  { id: 'svitanok', title: 'Світанок', artist: 'Ліс і Луна', kind: 'EP', year: 2025, alt: 'Обкладинка «Світанок»: теплі персикові хребти на світлому небі' },
  { id: 'dosch', title: 'Дощ', artist: 'Чорногора', kind: 'альбом', year: 2024, alt: 'Обкладинка «Дощ»: сірі гори в серпанку під хмарним небом' },
  { id: 'snih', title: 'Сніг', artist: 'Гірський туман', kind: 'альбом', year: 2024, alt: 'Обкладинка «Сніг»: блакитні засніжені хребти й місяць' },
  { id: 'polonyna', title: 'Полонина. Ремікси', artist: 'різні виконавці', kind: 'збірка', year: 2026, alt: 'Обкладинка «Полонина. Ремікси»: нічні зелені хребти зі смереками' },
];
const LOAD_DELAY = 1600; // мс, імітація мережі

const catalogSection = document.querySelector('#releases');
const stateBlocks = [...catalogSection.querySelectorAll('[data-state]')];
const switcherButtons = [...catalogSection.querySelectorAll('[data-show-state]')];
const releaseList = catalogSection.querySelector('[data-part="release-list"]');
const releaseCount = catalogSection.querySelector('[data-part="release-count"]');
const searchInput = catalogSection.querySelector('[data-part="release-search"]');
const failNextBox = catalogSection.querySelector('[data-part="fail-next"]');
const announce = catalogSection.querySelector('[data-part="state-announce"]');
const emptyTitle = catalogSection.querySelector('[data-part="empty-title"]');
const emptyText = catalogSection.querySelector('[data-part="empty-text"]');
const emptyCta = catalogSection.querySelector('[data-part="empty-cta"]');
const refreshBtn = catalogSection.querySelector('[data-action="refresh"]');

let catalogLoaded = false;
let releases = [];      // те, що «повернув сервер», мінус прибрані користувачем
let emptyReason = 'filter';
let loadTimer = null;
let currentState = null;

const STATE_MESSAGES = {
  loading: 'Завантаження релізів…',
  content: '',
  empty: '',
  error: 'Помилка завантаження. Можна повторити спробу.',
};

const pluralReleases = (n) => pluralUk(n, ['реліз', 'релізи', 'релізів']);

// Головна функція: показує один стан і ховає три інші
function renderState(stateName) {
  if (!isValidState(stateName)) return;
  currentState = stateName;
  stateBlocks.forEach((block) => block.classList.toggle('is-hidden', block.dataset.state !== stateName));
  switcherButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.showState === stateName)));
  catalogSection.setAttribute('aria-busy', String(stateName === 'loading'));
  catalogSection.classList.toggle('is-loading', stateName === 'loading');
  refreshBtn.disabled = stateName === 'loading';
  if (stateName !== 'content') releaseCount.textContent = stateName === 'loading' ? 'Завантаження…' : '';
  const message = STATE_MESSAGES[stateName];
  if (message) announce.textContent = message;
}

function showEmpty(reason) {
  emptyReason = reason;
  if (reason === 'filter') {
    emptyTitle.textContent = 'Нічого не знайдено';
    emptyText.textContent = `За запитом «${searchInput.value.trim()}» релізів немає. Спробуйте іншу назву.`;
    emptyCta.textContent = 'Скинути фільтр';
  } else {
    emptyTitle.textContent = 'Список релізів порожній';
    emptyText.textContent = 'Ви прибрали всі релізи з каталогу. Поверніть початковий список.';
    emptyCta.textContent = 'Відновити список';
  }
  renderState('empty');
  announce.textContent = `${emptyTitle.textContent}. ${emptyText.textContent}`;
}

function createCard(item, index) {
  const li = document.createElement('li');
  li.className = index === 0 ? 'release release--featured' : 'release';
  li.dataset.id = item.id;

  const img = document.createElement('img');
  img.className = 'release__img';
  img.src = `${item.id}-400.webp`;
  img.srcset = `${item.id}-400.webp 400w, ${item.id}-800.webp 800w`;
  img.sizes = index === 0 ? '(max-width: 560px) 100vw, 400px' : '(max-width: 560px) 50vw, 200px';
  img.width = 400;
  img.height = 400;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = item.alt;

  const body = document.createElement('div');
  body.className = 'release__body';
  const h3 = document.createElement('h3');
  h3.className = 'release__title';
  h3.textContent = item.title;
  const meta = document.createElement('p');
  meta.className = 'release__meta';
  meta.textContent = `${item.artist}, ${item.kind}, ${item.year}`;
  body.append(h3, meta);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'release__remove';
  remove.setAttribute('aria-label', `Прибрати «${item.title}» з каталогу`);
  remove.textContent = '×';
  remove.addEventListener('click', () => removeRelease(item.id));

  li.append(img, body, remove);
  return li;
}

// Показ даних з урахуванням фільтра; автоматично переходить у empty
function renderList() {
  const q = searchInput.value.trim();
  if (releases.length === 0) return showEmpty('removed');
  const visible = filterReleases(releases, q);
  if (visible.length === 0) return showEmpty('filter');

  releaseList.replaceChildren(...visible.map(createCard));
  releaseCount.textContent = q
    ? `Знайдено ${pluralReleases(visible.length)} з ${releases.length}`
    : pluralReleases(releases.length);
  renderState('content');
  announce.textContent = releaseCount.textContent;
}

function removeRelease(id) {
  const idx = [...releaseList.children].findIndex((li) => li.dataset.id === id);
  releases = releases.filter((r) => r.id !== id);
  renderList();
  // Фокус на сусідню кнопку «прибрати», щоб клавіатура не губилась
  if (currentState === 'content') {
    const buttons = releaseList.querySelectorAll('.release__remove');
    (buttons[Math.min(idx, buttons.length - 1)] || searchInput).focus();
  } else {
    emptyCta.focus();
  }
}

// Імітація асинхронного запиту: loading → (1,6 с) → content або error
function loadReleases({ fail = false } = {}) {
  window.clearTimeout(loadTimer);
  renderState('loading');
  const willFail = fail || failNextBox.checked;
  loadTimer = window.setTimeout(() => {
    if (willFail) {
      failNextBox.checked = false; // збій лише один раз, повторна спроба вдасться
      renderState('error');
      catalogSection.querySelector('[data-action="retry"]').focus({ preventScroll: true });
      return;
    }
    catalogLoaded = true;
    releases = RELEASES.map((r) => ({ ...r }));
    renderList();
  }, LOAD_DELAY);
}

// Кнопки «Оновити» і «Повторити спробу»
refreshBtn.addEventListener('click', () => loadReleases());
catalogSection.querySelector('[data-action="retry"]').addEventListener('click', () => loadReleases());

// Кнопка порожнього стану: скинути фільтр або повернути список
emptyCta.addEventListener('click', () => {
  if (emptyReason === 'filter') {
    searchInput.value = '';
  } else {
    releases = RELEASES.map((r) => ({ ...r }));
    catalogLoaded = true;
  }
  renderList();
  searchInput.focus();
});

// Фільтр: подія input, миттєва перебудова списку
searchInput.addEventListener('input', () => {
  if (currentState === 'loading' || currentState === 'error') return;
  if (releases.length === 0 && emptyReason === 'removed') return;
  renderList();
});
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && searchInput.value) {
    searchInput.value = '';
    renderList();
  }
});

// Панель тестування: показ будь-якого стану вручну
switcherButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    window.clearTimeout(loadTimer);
    const target = btn.dataset.showState;
    if (target === 'content') {
      if (releases.length === 0) releases = RELEASES.map((r) => ({ ...r }));
      searchInput.value = '';
      catalogLoaded = true;
      renderList();
    } else if (target === 'empty') {
      showEmpty('removed');
    } else {
      renderState(target);
    }
  });
});

// Перший показ: маршрут з адреси (можна відкрити посилання …#feedback одразу)
if (window.location.hash && !routeFromHash()) history.replaceState(null, '', `#${DEFAULT_ROUTE}`);
showRoute(routeFromHash() || DEFAULT_ROUTE, { initial: true });

// =====================================================================
// 8. МОНІТОР ГЛОБАЛЬНОГО СТАНУ: таймер сесії на window.setInterval()
// Лічильник живе у шапці, яка не змінюється під час переходів між розділами.
// У SPA він не скидається; у MPA-версії (папка mpa/) обнуляється на кожній сторінці.
// =====================================================================
const sessionOut = document.querySelector('[data-part="session-time"]');
const sessionStart = Date.now();

function tickSession() {
  const total = Math.floor((Date.now() - sessionStart) / 1000);
  sessionOut.textContent = formatDuration(total);
  sessionOut.dateTime = `PT${total}S`;
}

window.setInterval(tickSession, 1000);
tickSession();

markCurrent(0);
