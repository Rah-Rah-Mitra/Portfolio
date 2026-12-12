import { get } from '@vercel/blob';
import { checkBearer } from '../server/bearer.mjs';
import { letterById } from '../server/letters.mjs';

// GET /api/letters?id=<letter id>, Authorization: Bearer <PORTFOLIO_JOB_TOKEN>.
// Streams the SIGNED copy of a recommendation letter from the private Blob
// store. The redacted copies are public files (server/letters.mjs publicUrl)
// and need none of this. The token is read from the header only: a token in a
// URL lands in logs, history and referrers.

const json = (status, error) => new Response(JSON.stringify({ error }), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

export const GET = async (request) => {
  const letter = letterById(new URL(request.url).searchParams.get('id'));
  if (!letter) return json(404, 'Unknown letter.');
  const verdict = checkBearer(request.headers.get('authorization'));
  if (verdict === 'unconfigured') return json(503, 'Signed letters are not configured on this deployment.');
  if (verdict !== 'ok') return json(401, 'Unauthorized.');
  let result;
  try {
    result = await get(letter.blobPath, { access: 'private' });
  } catch (error) {
    // No Blob credentials on this deployment, or the store refused: never echo
    // the SDK's message, which can name the store.
    console.warn('[letters]', letter.id, error?.name ?? 'BlobError');
    return json(503, 'The signed letter store is unavailable.');
  }
  if (!result || result.statusCode !== 200 || !result.stream) return json(502, 'The signed letter has not been uploaded.');
  return new Response(result.stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${letter.filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
};

export const POST = () => json(405, 'Use GET with an Authorization header.');
