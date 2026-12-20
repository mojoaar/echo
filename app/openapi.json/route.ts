import { openApiDocument } from '@/lib/openapi';
import { getVersion } from '@/lib/version';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(openApiDocument(getVersion()), {
    headers: { 'cache-control': 'public, max-age=300' },
  });
}
