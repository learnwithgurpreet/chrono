"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AccessGate() {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!passcode.trim()) {
      setError("Please enter the access passcode.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "Incorrect passcode.");
        return;
      }
      router.refresh();
    } catch {
      setError("Unable to verify passcode right now.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="access-gate">
      <div className="hero-glow" aria-hidden="true" />
      <div className="modal-card access-gate-card">
        <div className="access-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="8" />
              <path d="M12 7.5V12l3 2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.5 2.5h5M9.5 21.5h5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="brand-text">
            Chrono<span>Log</span>
          </span>
        </div>

        <p className="eyebrow">Protected Archive</p>
        <h1 className="modal-title">Enter Access Passcode</h1>
        <p className="modal-subtitle">
          This site is private. Enter the passcode once and it will be remembered in your browser
          cookies.
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="access-passcode-input">Passcode</label>
            <input
              type="password"
              id="access-passcode-input"
              className="input input-block"
              placeholder="Enter passcode"
              autoComplete="off"
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              required
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? "Checking..." : "Unlock"}
          </button>
        </form>
      </div>
    </main>
  );
}
