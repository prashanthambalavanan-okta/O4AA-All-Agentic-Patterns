import React from 'react';
import { login } from '../api.js';

export default function Login({ notice }) {
  return (
    <div className="login">
      <div className="login-card">
        {notice && <div className="login-notice">{notice}</div>}
        <h1>Agent Authorization Patterns</h1>
        <p>Sign in to explore how AI agents securely access apps, APIs and other agents with Okta.</p>
        <button className="btn-primary" onClick={login}>
          Sign in with Okta
        </button>
      </div>
    </div>
  );
}
