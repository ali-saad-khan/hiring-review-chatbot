// Works out whether a question is about one candidate, and whether it asks about personal traits.
const PERSONAL = /\b(how old|age|aged|gender|male|female|nationality|race|ethnicity|religion|married|marital|photo|born|birth ?(day|date)?|pregnan\w*|disabilit\w*)\b/i;

export const asksPersonal = (question: string) => PERSONAL.test(question);

const words = (name: string) =>
  name.replace(/\(.*?\)/g, ' ').split(',')[0].split(/\s+/).map((w) => w.replace(/[^\p{L}'-]/gu, '')).filter((w) => w.length >= 3);

/** Full name first, then a capitalised first or last name that belongs to only one candidate. */
export function candidatesNamed<T extends { facts: { candidate_name: string } }>(question: string, records: T[]): T[] {
  const lower = question.toLowerCase();
  const full = records.filter((r) => r.facts.candidate_name.length > 4 && lower.includes(r.facts.candidate_name.toLowerCase()));
  if (full.length) return full;
  // The first word of a sentence is capitalised anyway, so it is not treated as a name.
  const asked = new Set(
    (question.match(/\p{L}[\p{L}'-]*/gu) ?? []).slice(1).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w.replace(/'s$/i, '').toLowerCase()),
  );
  return records.filter((r) => words(r.facts.candidate_name).some((w) => asked.has(w.toLowerCase())));
}
