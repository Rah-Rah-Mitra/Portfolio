import React from 'react';

type Form = React.ComponentType<{ letterId: string }>;

// A Proof row's signed-copy disclosure. Only the closed <details> is in the main
// bundle, which has little room left under its cap (CLAUDE.md); the token form
// is LetterUnlockForm, imported the first time a visitor opens it.
export const LetterUnlock: React.FC<{ letterId: string }> = ({ letterId }) => {
  const [form, setForm] = React.useState<{ Form: Form } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const load = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!event.currentTarget.open || form) return;
    import('./LetterUnlockForm').then(({ LetterUnlockForm }) => setForm({ Form: LetterUnlockForm }), () => setFailed(true));
  };
  return (
    <details className="wb-letter" onToggle={load}>
      <summary>Signed copy (token)</summary>
      {form ? <form.Form letterId={letterId} /> : <p className="wb-letter-status" role="status">{failed ? 'Could not load. Reload the page to try again.' : ''}</p>}
    </details>
  );
};
