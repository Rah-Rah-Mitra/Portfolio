import { decodeSpec, renderResume, specSchema } from '../server/resumeRender.mjs';
import { pools, profile } from '../server/resumeContent.mjs';
import { parseLink, specOfLink } from '../server/shortLinks.mjs';

// https://rahul-mitra.com/api/resume?spec=<base64url deflated JSON>&format=pdf|docx|md
// https://rahul-mitra.com/r/<id>.pdf|docx|md   (vercel.json rewrites it here as ?link=)
//
// The first is stateless: the spec in the URL is the whole résumé, so a built
// document is reproducible from its link with no storage behind it. The second is
// the short form Rahul's own builds get, its spec stored under the id
// (server/shortLinks.mjs). Both specs pass the same validation below.
//
// This endpoint is unauthenticated, so every field of a spec is something a
// stranger can put on a document served under Rahul's name. Nothing here is
// free text: content is pool ids, and the two fields that are prose — the
// printed section headings and the `subject` that becomes the document title —
// are closed enums in specSchema. A caller chooses among Rahul's words; it
// cannot write one. (This comment used to claim as much while `title` was an
// 80-character free string on every section — which is exactly how eight
// sections of arbitrary prose could be printed through here.)
const TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  md: 'text/markdown; charset=utf-8',
};

const fail = (message, status = 400) => Response.json({ error: message }, {
  status,
  headers: { 'Access-Control-Allow-Origin': '*' },
});

const build = async (rawSpec, format, download) => {
  const parsed = specSchema.safeParse(rawSpec);
  if (!parsed.success) {
    return fail(`Invalid résumé spec: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`);
  }
  let result;
  try {
    result = await renderResume(parsed.data, pools, profile);
  } catch (error) {
    // Unknown entry/bullet/skills-line ids land here; tell the caller which.
    return fail(error instanceof Error ? error.message : 'Could not render résumé');
  }
  const name = `rahul-mitra-${(parsed.data.slug ?? 'custom').replace(/[^a-z0-9-]/gi, '')}.${format}`;
  const body = format === 'md' ? result.markdown : result[format];
  return new Response(body, {
    headers: {
      'Content-Type': TYPES[format],
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*',
      // Without this the two custom headers below are invisible to any
      // cross-origin caller, which is every caller this endpoint has.
      'Access-Control-Expose-Headers': 'X-Resume-Pages, X-Resume-Fit',
      'X-Resume-Pages': String(result.pages),
      // How many bullets a short-first fit gave their short wording, if any.
      'X-Resume-Fit': `${result.fit.bodyPt}pt/${result.fit.marginIn}in${result.fit.swaps?.length ? ` ${result.fit.swaps.length} SHORT` : ''}${result.fit.fitted ? '' : ' OVERFLOW'}`,
    },
  });
};

const formatOf = (url) => {
  const format = (url.searchParams.get('format') ?? 'pdf').toLowerCase();
  return format in TYPES ? format : null;
};

export const OPTIONS = () => new Response(null, {
  status: 204,
  headers: {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  },
});

// The path is read as well as the rewrite's ?link=, because a platform may hand
// a rewritten request over with its original URL.
const linkOf = (url) => url.searchParams.get('link') ?? /^\/r\/([^/]+)$/.exec(url.pathname)?.[1] ?? null;

const fromLink = async (value, url) => {
  const link = parseLink(value);
  const format = link?.format ?? formatOf(url);
  if (!format) return fail('format must be pdf, docx or md');
  let spec;
  try {
    spec = link && await specOfLink(link.id);
  } catch {
    return fail('This résumé link cannot be opened right now. Try again in a minute.', 503);
  }
  if (!spec) return fail('No résumé has this link.', 404);
  return build(spec, format, url.searchParams.get('download') === '1');
};

export const GET = async (request) => {
  const url = new URL(request.url);
  const link = linkOf(url);
  if (link !== null) return fromLink(link, url);
  const format = formatOf(url);
  if (!format) return fail('format must be pdf, docx or md');
  let spec;
  try {
    spec = decodeSpec(url.searchParams.get('spec'));
  } catch {
    return fail('spec must be base64url-encoded deflated JSON; build it with the build_resume MCP tool');
  }
  return build(spec, format, url.searchParams.get('download') === '1');
};

// POST takes the spec as a plain JSON body, for specs too long to sit in a URL.
export const POST = async (request) => {
  const url = new URL(request.url);
  const format = formatOf(url);
  if (!format) return fail('format must be pdf, docx or md');
  let body;
  try {
    body = await request.json();
  } catch {
    return fail('Invalid JSON body');
  }
  return build(body.spec ?? body, format, url.searchParams.get('download') === '1');
};
