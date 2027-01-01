// The section a quote sits under, read from the resume itself rather than taken from the model.
import { normalise } from './text';

const HEADING = /^[^a-z0-9]*((professional|work|relevant|additional|accounting|finance|career|technical|core|key)\s+)*(experience|employment( history)?|work history|education( (and|&) \w+)?|skills( (and|&) \w+)?|summary|profile|objective|certifications?( (and|&) \w+)?|licenses?( (and|&) \w+)?|projects?|qualifications|competencies|expertise|proficiencies|activities|leadership( \w+)?|volunteer\w*( \w+)?|about( me)?|awards|achievements|technology|software|tools)\b[^a-z0-9]*$/i;

export function sectionOf(text: string, quote: string): string {
  const lines = text.split('\n');
  const flat = lines.map(normalise);
  const target = normalise(quote);
  const at = flat.join('').indexOf(target);
  if (!target || at < 0) return '';
  let seen = 0;
  let heading = '';
  for (const [i, line] of lines.entries()) {
    // Some layouts space out heading letters: "E X P E R I E N C E".
    const trimmed = /^(\p{L} ){3,}\p{L}/u.test(line.trim()) ? line.trim().replace(/(?<=\p{L}) (?=\p{L}( |$))/gu, '') : line.trim();
    if (trimmed.length <= 45 && HEADING.test(trimmed)) heading = trimmed.replace(/[:|]+$/, '');
    seen += flat[i].length;
    if (seen > at) break;
  }
  return heading;
}
