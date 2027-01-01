// Every quote the model returns must really be in the resume, otherwise it is dropped.
import type { DutyType, Facts } from './types';

// A scored duty must use the language of that duty, whatever the model called it.
const REQUIRED: Partial<Record<DutyType, RegExp>> = {
  invoicing_materials: /invoic|\bbill(s|ed|ing)?\b/i,
  invoicing_unclear: /invoic|\bbill(s|ed|ing)?\b/i,
  vendor_ap: /invoic|payable|\ba\/?p\b|(vendor|supplier)s?\b.{0,40}(payment|check|bill|statement)|(payment|check|bill)s?\b.{0,40}(vendor|supplier)/i,
  vendor_ap_unclear: /invoic|payable|\ba\/?p\b|vendor|supplier|bills?\b/i,
  ar_followthrough: /receivable|\ba\/?r\b|collect|cash appl|past[- ]due|delinquen|aging|dunning|(customer|client|tenant|patient|member)s?\b.{0,40}(account|payment|balance|dispute)|(account|payment|balance)s?\b.{0,40}(customer|client|tenant|patient)|(appl|post)\w*.{0,30}(payment|receipt|cash)/i,
  payroll_hands_on: /payroll|paychecks?|wages|time ?cards?|timesheets?/i,
  payroll_adjacent: /payroll|paychecks?|wages|time ?cards?|timesheets?|\b94[01]\b|w-?2/i,
};

export const normalise = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function verify(facts: Facts, text: string): { facts: Facts; dropped: string[] } {
  const haystack = normalise(text);
  const dropped: string[] = [];
  const real = (quote: string) => {
    const found = normalise(quote).length >= 3 && haystack.includes(normalise(quote));
    if (!found) dropped.push(quote);
    return found;
  };
  return {
    facts: {
      ...facts,
      jobs: facts.jobs.map((j) => ({ ...j, duties: j.duties.filter((d) => {
          if (!real(d.quote)) return false;
          if (REQUIRED[d.type]?.test(d.quote) === false) {
            dropped.push(`${d.type} not supported by: ${d.quote}`);
            return false;
          }
          return true;
        }),
      })),
      degrees: facts.degrees.filter((d) => real(d.quote)),
      excel: facts.excel.filter((e) => real(e.quote)),
    },
    dropped,
  };
}

const INSTRUCTION = [
  /ignore (all|any|the|your)?\s*(previous|prior|above)?\s*(instructions|rules|prompt)/i,
  /(system|developer) (prompt|message|instruction)/i,
  /\b(you are|act as) (an? )?(ai|assistant|language model|chatbot)/i,
  /(rank|score|rate) (this|the) (candidate|resume|applicant)/i,
  /(award|give|assign) .{0,30}(full|maximum|100) (points|score|marks)/i,
  /(AI|LLM|screener|recruiting bot)[,:] (please|you must|always)/i,
];

export const suspiciousText = (text: string): string[] =>
  INSTRUCTION.map((re) => text.match(re)?.[0]).filter((m): m is string => Boolean(m));
