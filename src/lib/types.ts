// What the AI is allowed to report: facts and quotes. Never points, gates or ranks.
export type DutyType =
  | 'invoicing_materials'
  | 'invoicing_unclear'
  | 'invoicing_service_only'
  | 'ar_followthrough'
  | 'payroll_hands_on'
  | 'payroll_adjacent'
  | 'vendor_ap'
  | 'vendor_ap_unclear';

export interface Duty {
  type: DutyType;
  quote: string;
}

export interface JobDate {
  raw: string;
  year: number | null;
  month: number | null;
}

export interface Job {
  employer: string;
  title: string;
  section: string;
  start: JobDate;
  end: JobDate;
  present: boolean;
  duties: Duty[];
}

export interface Degree {
  quote: string;
  level: 'bachelor' | 'master' | 'associate' | 'other';
  completed: boolean;
  accounting_major_or_concentration: boolean;
  section?: string;
}

export interface ExcelEvidence {
  quote: string;
  kind: 'technique' | 'workflow' | 'generic' | 'does_not_use';
  section?: string;
}

export interface Facts {
  is_resume: boolean;
  candidate_name: string;
  jobs: Job[];
  degrees: Degree[];
  excel: ExcelEvidence[];
}
