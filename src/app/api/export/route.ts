import { buildRows, toWorkbook } from '@/lib/report';

export async function POST(request: Request) {
  const { records, unreadable = [] } = await request.json();
  const report = buildRows(records);
  const buffer = await toWorkbook(report.rows, [...report.unreadable, ...unreadable]);
  return new Response(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="ranking.xlsx"',
    },
  });
}
