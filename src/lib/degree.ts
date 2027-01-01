// Degree wording and completion are read from the resume's own lines, not from the model's flags.
import { normalise } from './text';
import type { Degree } from './types';

const NAMES_ACCOUNTING = /(major|concentration|emphasis|specialization)\s*(in|:|of)?\s*account(ing|ancy)/i;
const UNFINISHED = /expected|anticipated|in[\s-]progress|pursuing|candidate\b|not completed|incomplete|toward|\bpresent\b|\b(20(2[7-9]|[3-9]\d))\b/i;
const DEGREE_LINE = /(bachelor[^\n]{0,60}account(ing|ancy)|\bb\.?\s?(s|a|b\.?a)\.?,?\s+(in\s+)?account(ing|ancy)|(major|concentration)\s*(in|:)\s*account(ing|ancy))/i;

/** Completes each degree with its neighbouring major line and finds accounting degrees the model skipped. */
export function readDegrees(degrees: Degree[], text: string): Degree[] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const locate = (quote: string) => lines.findIndex((l) => normalise(l).includes(normalise(quote)) || (l.length > 12 && normalise(quote).includes(normalise(l))));

  const withContext = (d: Degree): Degree => {
    const at = locate(d.quote);
    if (at < 0) return { ...d, completed: !UNFINISHED.test(d.quote) };
    const next = lines[at + 1] ?? '';
    const before = /expected (completion|graduation)/i.test(lines[at - 1] ?? '') ? lines[at - 1] : '';
    const own = `${before} ${lines[at]} ${/^\W*(expected|anticipated|in[\s-]progress|graduat)/i.test(next) ? next : ''}`;
    const major = [lines[at - 1], next].find((l) => l && NAMES_ACCOUNTING.test(l));
    const quote = major && !/account/i.test(d.quote) ? `${d.quote} — ${major}` : d.quote;
    return { ...d, quote, completed: !UNFINISHED.test(`${d.quote} ${own}`) };
  };

  const result = degrees.map(withContext);
  const covered = result.some((d) => d.level === 'bachelor' && /account/i.test(d.quote));
  if (!covered) {
    const line = lines.find((l) => l.length < 160 && DEGREE_LINE.test(l) && !/master|minor|associate/i.test(l));
    if (line) result.push(withContext({ quote: line, level: 'bachelor', completed: true, accounting_major_or_concentration: true }));
  }
  return result;
}
