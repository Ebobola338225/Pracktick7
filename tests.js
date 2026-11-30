// =====================================================================
// Практична робота №7: модульні перевірки через console.assert().
// Файл підключено в <head> ПІСЛЯ app.js з defer, тому чисті функції з app.js
// уже визначені. Тести не чіпають DOM і localStorage: вони лише викликають
// функції з різними вхідними даними і порівнюють результат з очікуваним.
// =====================================================================

function runUnitTests() {
  let passed = 0;
  let failed = 0;

  // Обгортка над console.assert: рахує результат, але не зупиняє виконання
  function check(condition, message) {
    console.assert(condition, message);
    if (condition) passed += 1;
    else failed += 1;
  }

  const LONG_260 = 'a'.repeat(260);
  const XSS = '<img src=x onerror=alert(1)>';

  // ---------- checkName ----------
  check(checkName('Назар') === '', 'checkName: коректне ім\'я має проходити');
  check(checkName('') !== '', 'checkName: порожній рядок має давати помилку');
  check(checkName('     ') !== '', 'checkName: рядок з пробілів має давати помилку');
  check(checkName('Я') !== '', 'checkName: 1 символ менше мінімуму в 2');
  check(checkName('  Ян  ') === '', 'checkName: пробіли по краях обрізаються, «Ян» коректне');
  check(checkName('x'.repeat(41)) !== '', 'checkName: 41 символ більше максимуму в 40');
  check(checkName(null) !== '' && checkName(undefined) !== '' && checkName(42) !== '',
    'checkName: не-рядок (null, undefined, число) має давати помилку, а не виняток');

  // ---------- checkReviewText ----------
  check(checkReviewText('Дуже атмосферний альбом') === '', 'checkReviewText: звичайний відгук проходить');
  check(checkReviewText('   ') !== '', 'checkReviewText: лише пробіли не проходять');
  check(checkReviewText('Чудово') === 'Ще 4 симв. до мінімуму в 10 символів.', 'checkReviewText: 6 символів дає підказку «ще 4»');
  check(checkReviewText('a'.repeat(10)) === '', 'checkReviewText: рівно 10 символів (межа) проходить');
  check(checkReviewText('a'.repeat(300)) === '', 'checkReviewText: рівно 300 символів (межа) проходить');
  check(checkReviewText(LONG_260 + 'b'.repeat(41)) !== '', 'checkReviewText: 301 символ не проходить');
  check(checkReviewText(XSS) === '', 'checkReviewText: HTML-рядок валідний як текст (його безпеку забезпечує textContent)');
  check(checkReviewText({}) !== '', 'checkReviewText: об\'єкт замість рядка дає помилку');

  // ---------- checkRating ----------
  check(checkRating(5) === '' && checkRating('1') === '', 'checkRating: 5 і «1» коректні');
  check(checkRating(0) !== '' && checkRating(6) !== '', 'checkRating: 0 і 6 поза межами');
  check(checkRating(3.5) !== '', 'checkRating: дробове значення некоректне');
  check(checkRating('') !== '' && checkRating(null) !== '' && checkRating('abc') !== '', 'checkRating: порожнє, null і текст некоректні');

  // ---------- averageRating ----------
  check(averageRating([5, 4]) === '4,5', 'averageRating: (5+4)/2 = 4,5');
  check(averageRating(['5', '4', '5']) === '4,7', 'averageRating: рядки з data-атрибутів, (5+4+5)/3 ≈ 4,7');
  check(averageRating([]) === '—' && averageRating(null) === '—', 'averageRating: порожній масив або null дає «—»');

  // ---------- filterReleases ----------
  const sample = [
    { title: 'Ватра', artist: 'Гірський туман' },
    { title: 'Світанок', artist: 'Ліс і Луна' },
    { title: 'Сніг', artist: 'Гірський туман' },
  ];
  check(filterReleases(sample, 'гірський').length === 2, 'filterReleases: пошук за виконавцем без урахування регістру');
  check(filterReleases(sample, '  ВАТРА ').length === 1, 'filterReleases: пробіли по краях і верхній регістр');
  check(filterReleases(sample, '').length === 3 && filterReleases(sample, '   ').length === 3, 'filterReleases: порожній запит або пробіли повертають усе');
  check(filterReleases(sample, 'джаз').length === 0, 'filterReleases: немає збігів повертає порожній масив');
  check(filterReleases(sample, XSS).length === 0, 'filterReleases: HTML у запиті шукається як звичайний текст');
  check(filterReleases(sample, 'Сн') !== sample && sample.length === 3, 'filterReleases: повертає новий масив і не змінює вхідний');
  check(filterReleases(null, 'a').length === 0 && filterReleases(sample, 123).length === 3, 'filterReleases: некоректні типи не ламають функцію');

  // ---------- isValidRoute / isValidState ----------
  check(isValidRoute('catalog') && isValidRoute('feedback'), 'isValidRoute: відомі маршрути');
  check(!isValidRoute('') && !isValidRoute('Catalog') && !isValidRoute('zzz') && !isValidRoute(undefined), 'isValidRoute: порожній, інший регістр, невідомий і undefined відхиляються');
  check(['loading', 'content', 'empty', 'error'].every(isValidState), 'isValidState: чотири стани екрана');
  check(!isValidState('success') && !isValidState(null), 'isValidState: невідомий стан і null відхиляються');

  // ---------- pluralUk ----------
  const forms = ['відгук', 'відгуки', 'відгуків'];
  check(pluralUk(1, forms) === '1 відгук' && pluralUk(21, forms) === '21 відгук', 'pluralUk: 1 і 21 відгук');
  check(pluralUk(3, forms) === '3 відгуки' && pluralUk(24, forms) === '24 відгуки', 'pluralUk: 3 і 24 відгуки');
  check(pluralUk(5, forms) === '5 відгуків' && pluralUk(11, forms) === '11 відгуків' && pluralUk(14, forms) === '14 відгуків', 'pluralUk: 5, 11, 14 відгуків');
  check(pluralUk(0, forms) === '0 відгуків', 'pluralUk: 0 відгуків');

  // ---------- formatDuration ----------
  check(formatDuration(0) === '00:00' && formatDuration(125) === '02:05', 'formatDuration: 0 і 125 с');
  check(formatDuration(3599) === '59:59', 'formatDuration: 3599 с');
  check(formatDuration(-5) === '00:00' && formatDuration(NaN) === '00:00' && formatDuration('10') === '00:00', 'formatDuration: від\'ємне, NaN і рядок дають 00:00');

  const total = passed + failed;
  const summary = `Модульні тести: ${passed} з ${total} пройдено${failed ? `, ${failed} з помилкою` : ''}.`;
  if (failed) console.warn(summary);
  else console.info(summary);
  return { passed, failed, total };
}

runUnitTests();
