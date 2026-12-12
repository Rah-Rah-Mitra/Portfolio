import React from 'react';
import { track } from '../../lib/analytics';

// The form inside LetterUnlock, a lazy chunk loaded when the disclosure first
// opens. The signed copy of a recommendation letter, for whoever holds Rahul's
// bearer token (PORTFOLIO_JOB_TOKEN; api/letters.mjs). The redacted copy is the
// row's ordinary public link. The token is read from the field once, sent in a header
// and never kept: no React state, no storage, and the form is reset after the
// request. A blob link rather than window.open, so a popup blocker can't eat it.
export const LetterUnlockForm: React.FC<{ letterId: string }> = ({ letterId }) => {
  const fieldId = React.useId();
  const [href, setHref] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => () => { if (href) URL.revokeObjectURL(href); }, [href]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const token = (form.elements.namedItem('token') as HTMLInputElement).value.trim();
    form.reset();
    if (!token) return;
    setBusy(true); setStatus('Checking the token…');
    try {
      const response = await fetch(`/api/letters?id=${encodeURIComponent(letterId)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (response.ok) {
        setHref(URL.createObjectURL(await response.blob()));
        setStatus('Signed copy ready.');
      } else {
        setStatus(response.status === 401 ? 'That token was not accepted.' : 'The signed copy is not available right now.');
      }
      track('letter_unlock_attempted', { letter: letterId, status: response.status });
    } catch {
      setStatus('The request failed. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form className="wb-letter-form" onSubmit={submit}>
        <label htmlFor={fieldId}>Token</label>
        <input id={fieldId} className="input" name="token" type="password" autoComplete="off" spellCheck={false} required />
        <button className="btn btn-secondary" type="submit" disabled={busy}>Open</button>
      </form>
      <p className="wb-letter-status" role="status">{status}</p>
      {href && <a href={href} target="_blank" rel="noreferrer">Open signed copy ↗</a>}
    </>
  );
};
