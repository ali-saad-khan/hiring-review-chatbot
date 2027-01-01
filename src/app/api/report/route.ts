import { buildRows } from '@/lib/report';

export async function POST(request: Request) {
  const { records } = await request.json();
  return Response.json(buildRows(records));
}
