// shortLinks.mjs: short addresses for custom résumés, rahul-mitra.com/r/<id>.pdf
// (or .docx, .md), served by api/resume.mjs through a rewrite in vercel.json.
//
// The id is a hash of the spec, so the same selection always gets the same link
// and a caller never chooses one. A hash cannot be turned back into a spec, so
// the spec is stored under it, with no expiry: these links sit in applications
// for months. Only ids and enums are stored (specSchema), never text, and like a
// long link it renders from today's content.
//
// Only Rahul's own builds store one (isOwner, bearer.mjs). The build tools are
// open and the database also holds his application tracker, so a stranger must
// not be able to fill it; everyone else gets the long ?spec= link, which needs no
// storage. So does Rahul when storage is down: a build never fails over its link.
import { createHash } from 'node:crypto';
import snapshot from './portfolio-snapshot.json' with { type: 'json' };
import { ToolError, redis } from './redis.mjs';

const LINK = /^(?:https?:\/\/[^/]+\/r\/)?([0-9a-v]{8})(?:\.(pdf|docx|md))?$/;
const keyOf = (id) => `resume:link:${id}`;

// Key order is not part of a spec's meaning, and the build paths produce it in
// different orders: specSchema.parse() returns schema order, the ready-made path
// spreads a config. Sorting the keys before hashing is what makes an id a
// function of the selection rather than of the code path. Arrays keep their
// order, because bullet order IS meaning.
export const canonical = (value) => (Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
    : value);

/** `{ id, format }` from "k3f9x2mq", "k3f9x2mq.pdf" or the whole short URL; null for anything else. */
export const parseLink = (value) => {
  const match = LINK.exec(value ?? '');
  return match && { id: match[1], format: match[2] ?? null };
};

/** Stores a built spec and returns its short URLs, or null when it could not be stored. */
export const shortLinks = async (spec) => {
  const stored = JSON.stringify(canonical(spec));
  // 40 bits as 8 base-32 digits. NX never overwrites, and the read-back below
  // catches the one-in-a-trillion case where another spec already has the id.
  const id = parseInt(createHash('sha256').update(stored, 'utf8').digest('hex').slice(0, 10), 16).toString(32).padStart(8, '0');
  try {
    if (await redis('SET', keyOf(id), stored, 'NX') !== 'OK' && await redis('GET', keyOf(id)) !== stored) {
      console.warn('[short-links] not stored', id);
      return null;
    }
  } catch (error) {
    if (!(error instanceof ToolError)) throw error;
    console.warn('[short-links]', error.message);
    return null;
  }
  const url = (format) => new URL(`/r/${id}.${format}`, snapshot.site.canonicalUrl).href;
  return { pdfUrl: url('pdf'), docxUrl: url('docx') };
};

/** The spec behind a link id, or null when there is none. Throws ToolError when storage is down. */
export const specOfLink = async (id) => {
  const stored = await redis('GET', keyOf(id));
  return stored ? JSON.parse(stored) : null;
};
