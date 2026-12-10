import React from 'react';

// parts: [{ label, onClick? }] — the last part is the current location (not a link).
// home: { label, onClick } — an icon button before the trail that returns to the tab's start.
export default function Breadcrumbs({ parts, home }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {home && (
        <>
          <button type="button" className="crumb-home" onClick={home.onClick} title={home.label} aria-label={home.label}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h5v-6h4v6h5V9.5" />
            </svg>
          </button>
          <span className="crumb-sep" aria-hidden="true">/</span>
        </>
      )}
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
