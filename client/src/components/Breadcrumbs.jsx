import React from 'react';

// parts: [{ label, onClick? }] — the last part is the current location (not a link).
export default function Breadcrumbs({ parts }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {parts.map((p, i) => {
        const last = i === parts.length - 1;
        return (
          <React.Fragment key={i}>
            {i > 0 && <span className="crumb-sep" aria-hidden="true">/</span>}
            {last ? (
              <b aria-current="page">{p.label}</b>
            ) : (
              <button type="button" onClick={p.onClick}>{p.label}</button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
