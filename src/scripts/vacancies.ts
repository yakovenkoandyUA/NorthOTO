import { withBase } from '../utils/url';
import { parseVacanciesCsv, type Vacancy } from '../utils/vacancies-csv';

type UnitInfo = { id: string; mark: string; title: string; emblem?: string };

// Скільки карток видно одразу. Якщо їх більше, зʼявляється кнопка «Показати всі».
const MAX_VISIBLE_CARDS = 8;
// Фільтр з'являється, лише коли вакансій більше, ніж видно одразу: на коротких списках він зайвий.
const FILTER_FROM = MAX_VISIBLE_CARDS + 1;

// Напрям визначається за назвою посади: перше правило, що збіглося. Решта посад потрапляє в «Забезпечення».
// Щоб посада потрапила в інший напрям, додайте частину її назви в потрібне правило.
// Іконки 24×24, лінією в колір тексту.
const ICONS: Record<string, string> = {
  all: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  uav: 'M9 10h6v4H9zM9 10 6 7M15 10l3-3M9 14l-3 3M15 14l3 3M3 7h6M15 7h6M3 17h6M15 17h6',
  med: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  tech: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3.5 10.5 10 12M14 12l6.5-1.5M12 14v6.8',
  combat: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v6M12 16v6M2 12h6M16 12h6',
  support: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
};
const CATEGORIES: { id: string; label: string; test?: RegExp }[] = [
  { id: 'uav', label: 'БпЛА', test: /бпла|бпак|безпілот|дрон/ },
  { id: 'med', label: 'Медицина', test: /медик|медичн|фельдшер|санітар|фармацевт|лікар/ },
  { id: 'tech', label: 'Водії й техніка', test: /водій|механік|кранівник|електрик|майстер/ },
  { id: 'combat', label: 'Бойові', test: /стрілець|гранатомет|кулемет|снайпер|навідник|розвідник|міномет|номер обслуги|командир|варт/ },
  { id: 'support', label: 'Забезпечення' },
];
const lower = (text: string) => text.toLocaleLowerCase('uk');
const categoryOf = (v: Vacancy) => CATEGORIES.find((c) => !c.test || c.test.test(lower(v.title)))!.id;

async function loadVacancies(): Promise<Vacancy[]> {
  // Демо без PHP: таблиця, опублікована в Google як CSV, читається прямо з браузера (див. README).
  const sheetUrl = import.meta.env.PUBLIC_SHEET_CSV_URL;
  if (sheetUrl) {
    const res = await fetch(sheetUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parseVacanciesCsv(await res.text());
    if (!parsed) throw new Error('bad sheet');
    return parsed;
  }
  if (import.meta.env.DEV || import.meta.env.PUBLIC_DEMO === 'true') {
    // Локально й на демо-сайті PHP немає: показуємо демо-дані. ?state=empty|error перевіряє інші стани.
    const state = new URLSearchParams(location.search).get('state');
    if (state === 'error') throw new Error('demo error');
    if (state === 'empty') return [];
    return (await import('../data/vacancies.sample.json')).default.vacancies;
  }
  const res = await fetch(withBase('/api/vacancies.php'), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.vacancies)) throw new Error('bad payload');
  return data.vacancies;
}

// У таблиці частина може бути записана як «3066» або «3066 — 27 Печерська бригада».
const matchUnit = (units: UnitInfo[], raw: string) => units.find((u) => raw === u.id || raw.startsWith(`${u.id} `));

function emblemNode(unit: UnitInfo) {
  if (unit.emblem) {
    const img = document.createElement('img');
    img.className = 'emblem-img';
    img.src = unit.emblem;
    img.alt = '';
    return img;
  }
  const emblem = document.createElement('span');
  emblem.className = 'emblem';
  const inner = document.createElement('span');
  inner.textContent = unit.mark;
  emblem.append(inner);
  return emblem;
}

function stateMessage(text: string) {
  const p = document.createElement('p');
  p.className = 'vac__state';
  p.textContent = text;
  return p;
}

// Довгий опис обрізається рядками; кнопка «Детальніше» з'являється, тільки коли є що розгортати.
function refreshClamps(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('.vcard__desc').forEach((desc) => {
    const toggle = desc.nextElementSibling as HTMLButtonElement | null;
    if (!toggle?.classList.contains('vcard__toggle')) return;
    toggle.hidden = !desc.classList.contains('is-open') && desc.scrollHeight <= desc.clientHeight + 1;
  });
}

function renderCard(v: Vacancy, index: number, units: UnitInfo[], lockUnit: string) {
  const unit = matchUnit(units, v.unit);
  const node = document.createElement('article');
  node.className = 'vcard vcard--unit';
  node.style.setProperty('--i', String(index % 4));

  // На сторінці частини емблема й назва частини зайві: вона й так відома.
  if (unit && !lockUnit) {
    const emblem = emblemNode(unit);
    emblem.setAttribute('aria-hidden', 'true');
    node.append(emblem);
  }

  const title = document.createElement('h3');
  title.className = 'vcard__title';
  title.textContent = v.title;
  node.append(title);

  if (!lockUnit) {
    const where = document.createElement('p');
    where.className = 'vcard__unit';
    where.textContent = unit?.title ?? v.unit;
    node.append(where);
  }

  if (v.count > 1) {
    const need = document.createElement('p');
    need.className = 'vcard__need';
    need.textContent = `Потрібно: ${v.count}`;
    node.append(need);
  }

  if (v.description) {
    const desc = document.createElement('p');
    desc.className = 'vcard__desc';
    desc.textContent = v.description;
    node.append(desc);
    const toggle = document.createElement('button');
    toggle.className = 'vcard__toggle';
    toggle.type = 'button';
    toggle.textContent = 'Детальніше';
    toggle.hidden = true; // Показується лише якщо опис не вміщається, див. refreshClamps
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const open = desc.classList.toggle('is-open');
      toggle.textContent = open ? 'Згорнути' : 'Детальніше';
      toggle.setAttribute('aria-expanded', String(open));
    });
    node.append(toggle);
  }

  const params = new URLSearchParams({ vacancy: v.title });
  if (unit) params.set('unit', unit.id);
  const apply = document.createElement('a');
  apply.className = 'btn btn--sm vcard__apply';
  apply.href = withBase(`/?${params}#anketa`);
  apply.textContent = 'Відгукнутися';
  apply.setAttribute('aria-label', `Відгукнутися: ${v.title}${lockUnit ? '' : `, ${unit?.title ?? v.unit}`}`);
  apply.dataset.apply = '';
  apply.dataset.vacancy = v.title;
  apply.dataset.unit = unit?.id ?? '';
  const foot = document.createElement('div');
  foot.className = 'vcard__foot';
  foot.append(apply);
  node.append(foot);
  return node;
}

async function init(el: HTMLElement) {
  const units: UnitInfo[] = JSON.parse(el.querySelector('[data-units]')?.textContent ?? '[]');
  const list = el.querySelector<HTMLElement>('[data-list]')!;
  const more = el.querySelector<HTMLButtonElement>('[data-more]')!;
  const lockUnit = el.dataset.lockUnit ?? '';

  let everything: Vacancy[];
  try {
    everything = await loadVacancies();
  } catch {
    list.setAttribute('aria-busy', 'false');
    list.replaceChildren(stateMessage('Не вдалося завантажити вакансії. Спробуйте пізніше або одразу заповніть анкету.'));
    return;
  }

  // Лічильники в героях, меню та на плитках частин рахують усі вакансії, навіть на сторінці частини.
  const counts = new Map<string, number>();
  for (const v of everything) {
    const key = matchUnit(units, v.unit)?.id ?? v.unit;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  document.querySelectorAll<HTMLElement>('[data-vacancy-count]').forEach((c) => {
    c.textContent = String(everything.length);
    c.hidden = everything.length === 0;
  });
  document.querySelectorAll<HTMLElement>('[data-unit-count]').forEach((c) => {
    const n = counts.get(c.dataset.unitCount ?? '') ?? 0;
    const value = c.querySelector('[data-n]');
    if (value) value.textContent = String(n);
    c.hidden = n === 0;
  });

  const all = lockUnit ? everything.filter((v) => matchUnit(units, v.unit)?.id === lockUnit) : everything;
  const unitOf = new Map(all.map((v) => [v, matchUnit(units, v.unit)] as const));
  const category = new Map(all.map((v) => [v, categoryOf(v)] as const));

  // Стан фільтра: вибрана частина та напрям. Порожній рядок означає «усі».
  const filter = el.querySelector<HTMLElement>('[data-filter]');
  const unitBox = filter?.querySelector<HTMLElement>('[data-unit-chips]');
  const chipsBox = filter?.querySelector<HTMLElement>('[data-chips]');
  const found = filter?.querySelector<HTMLElement>('[data-found]');
  const reset = filter?.querySelector<HTMLButtonElement>('[data-reset]');
  let activeCategory = '';
  let activeUnit = '';

  const matches = (v: Vacancy, ignore?: 'unit' | 'category') => {
    if (ignore !== 'unit' && activeUnit && unitOf.get(v)?.id !== activeUnit) return false;
    if (ignore !== 'category' && activeCategory && category.get(v) !== activeCategory) return false;
    return true;
  };

  const svgIcon = (d: string) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  };
  const count = () => {
    const n = document.createElement('span');
    n.className = 'vfilter__n';
    return n;
  };

  // Напрями: кнопки з іконкою, назвою та кількістю.
  const chips = new Map<string, HTMLButtonElement>();
  const makeChip = (id: string, label: string) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'vfilter__chip';
    const name = document.createElement('span');
    name.textContent = label;
    chip.append(svgIcon(ICONS[id || 'all']), name, count());
    chip.addEventListener('click', () => {
      activeCategory = id;
      update();
    });
    chips.set(id, chip);
    return chip;
  };

  // Частини: плитки з шевроном і короткою назвою («25 бригада», «28 Чорнобильський»).
  const unitChips = new Map<string, HTMLButtonElement>();
  const makeUnitChip = (id: string, short: string, full: string, art: Node) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'vunit';
    if (id) chip.dataset.unit = id;
    chip.title = full;
    chip.setAttribute('aria-label', full);
    const pic = document.createElement('span');
    pic.className = 'vunit__pic';
    pic.append(art);
    const name = document.createElement('span');
    name.className = 'vunit__name';
    name.textContent = short;
    name.setAttribute('aria-hidden', 'true');
    const n = count();
    n.classList.add('vunit__n');
    chip.append(pic, name, n);
    chip.addEventListener('click', () => {
      activeUnit = id;
      update();
    });
    unitChips.set(id, chip);
    return chip;
  };

  if (filter && all.length >= FILTER_FROM) {
    filter.hidden = false;
    if (unitBox) {
      const withRows = units.filter((u) => all.some((v) => unitOf.get(v)?.id === u.id));
      const logo = document.createElement('img');
      logo.src = unitBox.dataset.allEmblem ?? '';
      logo.alt = '';
      unitBox.append(
        makeUnitChip('', 'Усі', 'Усі частини', logo),
        ...withRows.map((u) => {
          const art = emblemNode(u);
          art.setAttribute('aria-hidden', 'true');
          return makeUnitChip(u.id, u.title.split(' ').slice(0, 2).join(' '), u.title, art);
        }),
      );
    }
    const present = CATEGORIES.filter((c) => all.some((v) => category.get(v) === c.id));
    chipsBox?.append(makeChip('', 'Усі'), ...present.map((c) => makeChip(c.id, c.label)));
    reset?.addEventListener('click', () => {
      activeUnit = '';
      activeCategory = '';
      update();
      (unitChips.get('') ?? chips.get(''))?.focus();
    });
  }

  let rows = all;
  let expanded = false;
  function update() {
    rows = all.filter((v) => matches(v));
    expanded = false;
    // Лічильники кожної групи враховують вибір в іншій: напрями рахуються в межах частини і навпаки.
    const paint = (map: Map<string, HTMLButtonElement>, active: string, pool: Vacancy[], key: (v: Vacancy) => string | undefined) => {
      map.forEach((chip, id) => {
        const n = id ? pool.filter((v) => key(v) === id).length : pool.length;
        chip.querySelector('.vfilter__n')!.textContent = String(n);
        chip.setAttribute('aria-pressed', String(id === active));
        chip.disabled = n === 0 && id !== active;
      });
    };
    paint(chips, activeCategory, all.filter((v) => matches(v, 'category')), (v) => category.get(v));
    paint(unitChips, activeUnit, all.filter((v) => matches(v, 'unit')), (v) => unitOf.get(v)?.id);
    const filtered = !!(activeUnit || activeCategory);
    if (found) found.textContent = filtered ? `Знайдено: ${rows.length} з ${all.length}` : '';
    if (reset) reset.hidden = !filtered;
    if (found?.parentElement) found.parentElement.hidden = !filtered;
    render();
  }

  const render = () => {
    const visible = expanded ? rows : rows.slice(0, MAX_VISIBLE_CARDS);
    list.setAttribute('aria-busy', 'false');
    let empty: Node[];
    if (all.length === 0) empty = [stateMessage('Зараз відкритих вакансій немає. Ви все одно можете заповнити анкету.')];
    else empty = [stateMessage('За цими умовами вакансій немає. Спробуйте інший напрям або скиньте фільтр.')];
    list.replaceChildren(...(visible.length ? visible.map((v, index) => renderCard(v, index, units, lockUnit)) : empty));
    more.hidden = visible.length >= rows.length;
    more.textContent = `Показати всі (${rows.length})`;
    refreshClamps(list);
  };
  let resizeTimer: number | undefined;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => refreshClamps(list), 150);
  });
  document.fonts?.ready.then(() => refreshClamps(list));
  more.addEventListener('click', () => {
    expanded = true;
    render();
    // Кнопка зникла, тож переводимо фокус на першу нову картку.
    list.querySelectorAll<HTMLElement>('.vcard__apply')[MAX_VISIBLE_CARDS]?.focus({ preventScroll: true });
  });
  update();
}

const root = document.querySelector<HTMLElement>('[data-vacancies]');
if (root) init(root);
