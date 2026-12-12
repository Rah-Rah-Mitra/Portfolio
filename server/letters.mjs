// Rahul's recommendation letters. Each ships twice:
// - publicUrl: the signature-redacted copy, committed under public/ and linked
//   from the Proof window (portfolioData.ts achievements, by letterId).
// - blobPath: the signed copy, held ONLY in the project's private Vercel Blob
//   store and served by api/letters.mjs to a caller with the bearer token.
// The repository is public and Vercel builds from it, so a signed copy must
// never be committed anywhere in it (tests/letters.test.ts).
export const LETTERS = Object.freeze([
  Object.freeze({
    id: 'blended-amazon-robotics',
    title: 'BlendED x Amazon Robotics: Demonstrated Capability Report and recommendation',
    signer: 'Dan Shao, Project Lead (VP of Computer Vision, Machine Learning and AI, ZELIG); William Doolittle, Academic Coordinator, BlendED',
    issued: '2026-11-13',
    publicUrl: '/certificates/blended-amazon-robotics-recommendation-2026-redacted.pdf',
    blobPath: 'letters/blended-amazon-robotics-2026-signed.pdf',
    filename: 'Rahul-Mitra-BlendED-Amazon-Robotics-recommendation-signed.pdf',
  }),
  Object.freeze({
    id: 'abbott-commendation',
    title: 'Letter of Commendation, Abbott Nutrition',
    signer: 'Lester Eng, Director, Industrial Engineering and Analytics Services, Abbott Nutrition',
    issued: '2026-12-01',
    publicUrl: '/certificates/abbott-letter-of-commendation-2026-redacted.pdf',
    blobPath: 'letters/abbott-commendation-2026-signed.pdf',
    filename: 'Rahul-Mitra-Abbott-Letter-of-Commendation-signed.pdf',
  }),
]);

export const letterById = (id) => LETTERS.find((letter) => letter.id === id) ?? null;
