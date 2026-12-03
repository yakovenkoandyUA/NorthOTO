// Розбір CSV опублікованої Google Таблиці. Правила збігаються з parse_vacancies у public/api/lib.php:
// колонки шукаються за назвою, обов'язкові — «Опубліковано», «Частина», «Посада»; необов'язкові — «Опис», «Кількість».
export type Vacancy = { id: string; unit: string; title: string; description: string; count: number };

const PUBLISHED = ['TRUE', 'ТАК', 'ІСТИНА', 'ПРАВДА', 'YES', '1', '+'];

/** RFC 4180: лапки, коми та переноси рядків усередині клітинок. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

/** Повертає null, якщо обов'язкових колонок немає: тоді сайт не показує порожній список замість робочого. */
export function parseVacanciesCsv(text: string, maxRows = 200): Vacancy[] | null {
  const rows = parseCsvRows(text);
  const header = rows.shift();
  if (!header) return null;
  const columns = new Map<string, number>();
  header.forEach((name, i) => columns.set(name.trim().toLocaleLowerCase('uk'), i));
  for (const required of ['опубліковано', 'частина', 'посада']) if (!columns.has(required)) return null;
  const cell = (row: string[], column: string) => {
    const i = columns.get(column);
    return i === undefined ? '' : (row[i] ?? '').trim();
  };
  const vacancies: Vacancy[] = [];
  for (const row of rows) {
    if (vacancies.length >= maxRows) break;
    if (!PUBLISHED.includes(cell(row, 'опубліковано').toLocaleUpperCase('uk'))) continue;
    const title = cell(row, 'посада').slice(0, 160);
    if (!title) continue;
    const count = Math.max(1, Math.min(999, parseInt(cell(row, 'кількість').replace(/\D/g, ''), 10) || 1));
    vacancies.push({
      id: `r${vacancies.length}`,
      unit: cell(row, 'частина').slice(0, 120),
      title,
      description: cell(row, 'опис').slice(0, 1500),
      count,
    });
  }
  return vacancies;
}
