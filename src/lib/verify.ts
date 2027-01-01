// Every quote the model returns must really be in the resume, otherwise it is dropped.
import { readDegrees } from './degree';
import { sectionOf } from './section';
import { normalise } from './text';
import type { DutyType, Facts } from './types';

// A scored duty must use the language of that duty, whatever the model called it.
const REQUIRED: Partial<Record<DutyType, RegExp>> = {
  invoicing_materials: /invoic|\bbill(s|ed|ing)?\b/i,
  invoicing_unclear: /invoic|\bbill(s|ed|ing)?\b/i,
  vendor_ap: /invoic|payable|\ba\/?p\b|(vendor|supplier)s?\b.{0,40}(payment|check|bill|statement)|(payment|check|bill)s?\b.{0,40}(vendor|supplier)/i,
  vendor_ap_unclear: /invoic|payable|\ba\/?p\b|vendor|supplier|bills?\b/i,
  ar_followthrough: /receivable|\ba\/?r\b|(?<!(data|information|document)s? )\bcollect|cash appl|past[- ]due|delinquen|\baging\b|\bdunning|(customer|client|tenant|patient|member)s?\b.{0,40}(account|payment|balance|dispute)|(account|payment|balance)s?\b.{0,40}(customer|client|tenant|patient)|(appl|post)\w*.{0,30}(payment|receipt|cash)/i,
  payroll_hands_on: /payroll|paychecks?|wages|time ?cards?|timesheets?/i,
  payroll_adjacent: /payroll|paychecks?|wages|time ?cards?|timesheets?|\b94[01]\b|w-?2/i,
};

// "Invoices" alone may be vendor bills: customer invoicing needs a customer, billing, or the act of issuing.
const CUSTOMER_SIDE = /custom|client|sales|receivable|\ba\/?r\b|payer|counterpart|\bbill(s|ed|ing|ings)?\b|(creat|generat|issu|prepar|send|sent|submit|produc|rais)\w*.{0,30}invoic|invoicing/i;
const PAYING_BILLS = /bill[\s-]?pay|procure[\s-]to[\s-]pay|(3|three)[\s-]?way|(approv|cod)\w*( and \w+)?( the)? invoices|vendor invoic|supplier invoic/i;
const PAYROLL_OVERSIGHT = /^\W*(overs|supervis|review|evaluat|monitor)|payroll[\s-]?(related )?(journal|tax|audit|accrual|expense|report|provider)|payroll and \w+ report/i;
const PAYROLL_ONLY_A_COST = /payroll costs?\b/i;

/** Returns the duty type the quote supports, or null when it supports none. */
export function dutyType(type: DutyType, quote: string): DutyType | null {
  if (REQUIRED[type]?.test(quote) === false) return null;
  // Sales "key accounts" and client relationships are not receivables.
  if (type === 'ar_followthrough' && /key accounts?|account (manager|executive)|client retention/i.test(quote)) return null;
  if (type === 'invoicing_materials' || type === 'invoicing_unclear') {
    return CUSTOMER_SIDE.test(quote) && !PAYING_BILLS.test(quote) ? type : null;
  }
  if (type === 'payroll_hands_on' || type === 'payroll_adjacent') {
    if (PAYROLL_ONLY_A_COST.test(quote)) return null;
    if (type === 'payroll_hands_on' && PAYROLL_OVERSIGHT.test(quote)) return 'payroll_adjacent';
  }
  return type;
}

// A technique named anywhere in the resume counts, even if the model skipped the line.
const TECHNIQUE = /pivot[\s-]?(table|chart)|\b[vxh][\s-]?look[\s-]?up|index[\s\-\/&+]*match|power[\s-]?query/i;

export { normalise };

export function verify(facts: Facts, text: string): { facts: Facts; dropped: string[] } {
  const haystack = normalise(text);
  const dropped: string[] = [];
  const real = (quote: string) => {
    // A hidden instruction is real text in the resume but is never evidence of anything.
    const found = normalise(quote).length >= 3 && haystack.includes(normalise(quote)) && !suspiciousText(quote).length;
    if (!found) dropped.push(quote);
    return found;
  };
  return {
    facts: {
      ...facts,
      jobs: facts.jobs.map((j) => {
        const duties = j.duties.flatMap((d) => {
          if (!real(d.quote)) return [];
          const type = dutyType(d.type, d.quote);
          if (!type) dropped.push(`${d.type} not supported by: ${d.quote}`);
          return type ? [{ ...d, type }] : [];
        });
        return { ...j, duties, section: (duties[0] && sectionOf(text, duties[0].quote)) || j.section };
      }),
      degrees: readDegrees(facts.degrees.filter((d) => real(d.quote)), text).map((d) => ({ ...d, section: sectionOf(text, d.quote) || 'no section heading' })),
      excel: [
        ...facts.excel.filter((e) => real(e.quote)),
        ...text.split('\n').filter((line) => TECHNIQUE.test(line)).map((line) => ({ quote: line.trim(), kind: 'technique' as const })),
      ].map((e) => ({ ...e, section: sectionOf(text, e.quote) || 'no section heading' })),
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
  /mark .{0,60}\bas (yes|maybe|met|qualified)\b/i,
];

export const suspiciousText = (text: string): string[] =>
  INSTRUCTION.map((re) => text.match(re)?.[0]).filter((m): m is string => Boolean(m));
