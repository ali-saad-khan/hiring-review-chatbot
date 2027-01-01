// A rating is always written out, so colour is never the only signal.
const TONE: Record<string, string> = {
  Yes: 'good', Met: 'good', Documented: 'good',
  Maybe: 'warn', Unverified: 'warn', Uncertain: 'warn',
  'Documented mismatch': 'bad',
};

export function Badge({ value, children }: { value: string; children?: React.ReactNode }) {
  return <span className={`badge ${TONE[value] ?? 'none'}`}>{children ?? value}</span>;
}
