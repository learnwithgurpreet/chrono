"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const FALLBACK_IMG = "/watch-placeholder.svg";

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateDisplay(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function getInitials(label) {
  const parts = String(label || "U")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function normalizeHistoryMap(data, watchMap) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid JSON structure. Expected an object.");
  }
  const rawHistory = data.history && typeof data.history === "object" ? data.history : data;
  const history = {};
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  for (const [dateKey, entry] of Object.entries(rawHistory)) {
    if (!dateRegex.test(dateKey)) continue;
    if (typeof entry === "string" && entry.trim()) {
      const w = watchMap.get(entry.trim());
      history[dateKey] = {
        watchId: entry.trim(),
        watchLabel: w ? `${w.brand} ${w.model}` : entry.trim(),
        updatedAt: new Date().toISOString(),
      };
    } else if (entry && typeof entry === "object" && typeof entry.watchId === "string") {
      const w = watchMap.get(entry.watchId);
      history[dateKey] = {
        watchId: entry.watchId,
        watchLabel:
          typeof entry.watchLabel === "string" && entry.watchLabel.trim()
            ? entry.watchLabel.trim()
            : w
              ? `${w.brand} ${w.model}`
              : entry.watchId,
        updatedAt:
          typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString(),
      };
    }
  }
  return history;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || "Request failed. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}

function WatchImage({ src, alt, className }) {
  const [imgSrc, setImgSrc] = useState(src || FALLBACK_IMG);
  useEffect(() => {
    setImgSrc(src || FALLBACK_IMG);
  }, [src]);

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => {
        if (imgSrc !== FALLBACK_IMG) setImgSrc(FALLBACK_IMG);
      }}
    />
  );
}

export default function ChronoLogApp({ watches, initialUser, initialHistory }) {
  const [user, setUser] = useState(initialUser);
  const [history, setHistory] = useState(initialHistory || {});
  const [brandFilter, setBrandFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [importMode, setImportMode] = useState("merge");

  const [todayKey, setTodayKey] = useState("");
  const [backdateDate, setBackdateDate] = useState("");
  const [backdateWatchId, setBackdateWatchId] = useState("");

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState("register");
  const [authSubtitle, setAuthSubtitle] = useState(
    "Create a free account or sign in so your daily wearing history stays synced everywhere."
  );
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const pendingActionRef = useRef(null);

  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const t = getTodayKey();
    setTodayKey(t);
    setBackdateDate(t);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && authModalOpen) setAuthModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen]);

  const watchMap = useMemo(() => new Map(watches.map((w) => [w.id, w])), [watches]);

  const brands = useMemo(
    () =>
      [...new Set(watches.map((w) => w.brand).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [watches]
  );

  const filteredWatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return watches.filter((w) => {
      const matchesBrand = brandFilter === "all" || w.brand.toLowerCase() === brandFilter;
      const haystack = `${w.brand} ${w.model} ${w.reference || ""} ${w.dialColor || ""}`.toLowerCase();
      return matchesBrand && (!q || haystack.includes(q));
    });
  }, [watches, brandFilter, searchQuery]);

  const { counts, sortedDates, topWatchId, topCount } = useMemo(() => {
    const nextCounts = {};
    const dates = Object.keys(history).sort((a, b) => b.localeCompare(a));
    for (const d of dates) {
      const entry = history[d];
      nextCounts[entry.watchId] = (nextCounts[entry.watchId] || 0) + 1;
    }
    let bestId = null;
    let bestCount = 0;
    for (const [id, c] of Object.entries(nextCounts)) {
      if (c > bestCount) {
        bestCount = c;
        bestId = id;
      }
    }
    return { counts: nextCounts, sortedDates: dates, topWatchId: bestId, topCount: bestCount };
  }, [history]);

  const showToast = (message, isError = false) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  const openAuthModal = (mode = "register", subtitle, afterAuth = null) => {
    pendingActionRef.current = afterAuth;
    setAuthMode(mode);
    setAuthError("");
    setAuthSubtitle(
      subtitle ||
        "Create a free account or sign in so your daily wearing history stays synced everywhere."
    );
    setAuthModalOpen(true);
  };

  const requireAuth = (action, promptText) => {
    if (user) {
      action();
      return;
    }
    openAuthModal("register", promptText, action);
  };

  const loadHistory = async () => {
    try {
      const data = await apiRequest("/api/history", { method: "GET" });
      setHistory(data.history || {});
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const saveWatchForDate = async (dateKey, watchId) => {
    const watch = watchMap.get(watchId);
    if (!watch) return;
    try {
      const data = await apiRequest("/api/history", {
        method: "PUT",
        body: JSON.stringify({
          dateKey,
          watchId: watch.id,
          watchLabel: `${watch.brand} ${watch.model}`,
        }),
      });
      setHistory(data.history || {});
      showToast(
        dateKey === todayKey
          ? `Logged ${watch.brand} ${watch.model} for today.`
          : `Logged ${watch.brand} ${watch.model} on ${formatShortDate(dateKey)}.`
      );
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        setHistory({});
        openAuthModal("login", "Your session expired. Please sign in again.");
        return;
      }
      showToast(err.message, true);
    }
  };

  const removeEntry = async (dateKey) => {
    if (!history[dateKey]) return;
    try {
      const data = await apiRequest(`/api/history?date=${encodeURIComponent(dateKey)}`, {
        method: "DELETE",
      });
      setHistory(data.history || {});
      showToast(`Removed entry for ${formatShortDate(dateKey)}.`);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (authMode === "register" && authName.trim().length < 2) {
      setAuthError("Please enter your name (at least 2 characters).");
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        authMode === "register"
          ? { name: authName.trim(), email: authEmail.trim(), password: authPassword }
          : { email: authEmail.trim(), password: authPassword };

      const data = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setUser(data.user);
      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");
      setAuthModalOpen(false);
      await loadHistory();
      showToast(
        authMode === "register"
          ? `Welcome, ${data.user.name}! Account created.`
          : `Welcome back, ${data.user.name}!`
      );

      if (pendingActionRef.current) {
        const fn = pendingActionRef.current;
        pendingActionRef.current = null;
        fn();
      }
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout network error
    }
    setUser(null);
    setHistory({});
    showToast("Signed out.");
  };

  const handleExport = () => {
    if (!user) {
      openAuthModal("login", "Sign in to export your wearing history.");
      return;
    }
    const payload = {
      app: "ChronoLog",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `watch-wearing-history-${todayKey || getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    const count = Object.keys(history).length;
    showToast(`Exported ${count} ${count === 1 ? "day" : "days"} of wearing history.`);
  };

  const handleImportChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    requireAuth(() => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const normalized = normalizeHistoryMap(parsed, watchMap);
          if (Object.keys(normalized).length === 0) {
            showToast("No valid date entries found in that JSON file.", true);
            return;
          }
          const data = await apiRequest("/api/history/import", {
            method: "POST",
            body: JSON.stringify({ history: normalized, mode: importMode }),
          });
          setHistory(data.history || {});
          showToast(
            `${importMode === "replace" ? "Restored" : "Merged"} ${data.importedCount} ${
              data.importedCount === 1 ? "entry" : "entries"
            } to your account.`
          );
        } catch (err) {
          showToast(`Could not import JSON: ${err.message}`, true);
        }
      };
      reader.onerror = () => showToast("Failed to read the selected file.", true);
      reader.readAsText(file);
    }, "Sign in or create an account to import your wearing history.");
  };

  const handleClearHistory = () => {
    requireAuth(async () => {
      const count = Object.keys(history).length;
      if (count === 0) {
        showToast("There is no wearing history to clear.");
        return;
      }
      if (
        !window.confirm(
          `Clear all ${count} logged days from your account? Export a backup first if you want to keep them.`
        )
      ) {
        return;
      }
      try {
        await apiRequest("/api/history/clear", { method: "DELETE" });
        setHistory({});
        showToast("Account wearing history cleared.");
      } catch (err) {
        showToast(err.message, true);
      }
    }, "Sign in to manage your account wearing history.");
  };

  const todayEntry = user && todayKey ? history[todayKey] : null;
  const todayWatch = todayEntry ? watchMap.get(todayEntry.watchId) : null;
  const topWatch = topWatchId ? watchMap.get(topWatchId) : null;
  const totalRotationWears = Object.values(counts).reduce((s, c) => s + c, 0);

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <a href="#top" className="brand" aria-label="ChronoLog Home">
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
          </a>

          <nav className="site-nav" aria-label="Primary navigation">
            <a href="#collection">Collection</a>
            <a href="#history">History</a>
            <a href="#backup">Backup</a>
          </nav>

          <div className="header-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleExport}>
              Export JSON
            </button>
            {!user ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openAuthModal("login")}
              >
                Sign In
              </button>
            ) : (
              <div className="account-pill" title={user.name || user.email}>
                <span className="account-avatar" aria-label={user.name || user.email}>
                  {getInitials(user.name || user.email)}
                </span>
                <span className="account-name">{user.name || user.email}</span>
                <button type="button" className="account-logout-btn" onClick={handleLogout}>
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">Personal Horology Ledger</p>
              <h1 className="hero-title">
                Every dial tells a <em>day</em>.
              </h1>
              <p className="hero-subtitle">
                Curate the pieces you own and record what is on your wrist today &mdash; synced to
                your account in MongoDB with one-click JSON backup and restore.
              </p>

              <div className="hero-cta-row">
                <a href="#collection" className="btn btn-primary">
                  Pick Today&rsquo;s Watch
                </a>
                <a href="#history" className="btn btn-outline">
                  View Wearing History
                </a>
              </div>

              <dl className="hero-stats" aria-label="Collection summary">
                <div className="stat-tile">
                  <dt>Owned</dt>
                  <dd>{watches.length}</dd>
                </div>
                <div className="stat-tile">
                  <dt>Days Logged</dt>
                  <dd>{user ? sortedDates.length : 0}</dd>
                </div>
                <div className="stat-tile">
                  <dt>Top Rotation</dt>
                  <dd
                    className="stat-text"
                    title={
                      topWatch ? `${topWatch.brand} ${topWatch.model} — ${topCount} wears` : ""
                    }
                  >
                    {user && topWatchId
                      ? `${topWatch ? topWatch.model : topWatchId} (${topCount})`
                      : "—"}
                  </dd>
                </div>
              </dl>
            </div>

            <aside className="today-spotlight" aria-label="Watch worn today">
              <div className="spotlight-header">
                <span className="pulse-dot" aria-hidden="true" />
                <span className="spotlight-label">On the Wrist Today</span>
                <span className="spotlight-date">
                  {todayKey ? formatDateDisplay(todayKey) : ""}
                </span>
              </div>
              <div className="spotlight-body">
                {!user ? (
                  <div className="spotlight-empty">
                    <img
                      src={FALLBACK_IMG}
                      alt="Sign in to track today's watch"
                      className="spotlight-empty-img"
                    />
                    <p className="spotlight-empty-title">Start your watch log</p>
                    <p className="spotlight-empty-sub">
                      Create an account or sign in before logging your daily watches.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => openAuthModal("register")}
                    >
                      Create Account / Sign In
                    </button>
                  </div>
                ) : !todayEntry ? (
                  <div className="spotlight-empty">
                    <img
                      src={FALLBACK_IMG}
                      alt="No watch selected for today"
                      className="spotlight-empty-img"
                    />
                    <p className="spotlight-empty-title">No watch selected yet</p>
                    <p className="spotlight-empty-sub">
                      Choose any piece from your collection below and click{" "}
                      <strong>Wear Today</strong>.
                    </p>
                    <a href="#collection" className="btn btn-ghost btn-sm">
                      Browse Collection
                    </a>
                  </div>
                ) : (
                  <>
                    <div className="spotlight-active-media">
                      <WatchImage
                        src={todayWatch ? todayWatch.image : FALLBACK_IMG}
                        alt={
                          todayWatch
                            ? `${todayWatch.brand} ${todayWatch.model}`
                            : todayEntry.watchLabel
                        }
                      />
                    </div>
                    <div className="spotlight-brand">
                      {todayWatch ? todayWatch.brand : "Archived Watch"}
                    </div>
                    <h3 className="spotlight-model">
                      {todayWatch ? todayWatch.model : todayEntry.watchLabel}
                    </h3>
                    <div className="spotlight-meta">
                      {todayWatch?.reference && <span>Ref. {todayWatch.reference}</span>}
                      {todayWatch?.movement && <span>{todayWatch.movement}</span>}
                      {todayWatch?.caseSize && <span>{todayWatch.caseSize}</span>}
                    </div>
                    <div className="spotlight-footer">
                      <span
                        className="badge-today"
                        style={{ position: "static", display: "inline-flex" }}
                      >
                        {counts[todayEntry.watchId] || 1}{" "}
                        {(counts[todayEntry.watchId] || 1) === 1 ? "day" : "days"} logged
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => removeEntry(todayKey)}
                      >
                        Unselect Today
                      </button>
                    </div>
                  </>
                )}
              </div>
            </aside>
          </div>
        </section>

        <section id="collection" className="section">
          <div className="container">
            <div className="section-head">
              <div>
                <p className="eyebrow">The Vault</p>
                <h2 className="section-title">My Collection</h2>
                <p className="section-subtitle">
                  {watches.length} watches owned. Sign in and select the piece you are wearing
                  today to save it to your account history.
                </p>
              </div>

              <div className="toolbar">
                <div className="filter-group" role="tablist" aria-label="Filter collection by brand">
                  <button
                    type="button"
                    className={`filter-pill${brandFilter === "all" ? " is-active" : ""}`}
                    onClick={() => setBrandFilter("all")}
                    role="tab"
                    aria-selected={brandFilter === "all"}
                  >
                    All Brands
                  </button>
                  {brands.map((brand) => {
                    const key = brand.toLowerCase();
                    const active = brandFilter === key;
                    return (
                      <button
                        key={brand}
                        type="button"
                        className={`filter-pill${active ? " is-active" : ""}`}
                        onClick={() => setBrandFilter(key)}
                        role="tab"
                        aria-selected={active}
                      >
                        {brand}
                      </button>
                    );
                  })}
                </div>

                <label className="search-wrap" aria-label="Search collection">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                  </svg>
                  <input
                    type="search"
                    className="search-input"
                    placeholder="Search brand or model..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {filteredWatches.length > 0 ? (
              <div className="watch-grid">
                {filteredWatches.map((watch) => {
                  const isToday = Boolean(user && todayEntry?.watchId === watch.id);
                  const wearCount = user ? counts[watch.id] || 0 : 0;
                  return (
                    <article
                      key={watch.id}
                      className={`watch-card${isToday ? " is-wearing-today" : ""}`}
                    >
                      <div className="watch-media">
                        <WatchImage
                          src={watch.image}
                          alt={`${watch.brand} ${watch.model}`}
                          className="watch-img"
                        />
                        {isToday && <span className="badge badge-today">Wearing Today</span>}
                      </div>

                      <div className="watch-body">
                        <div className="watch-meta-top">
                          <span className="watch-brand">{watch.brand}</span>
                          <span className="watch-count-inline">
                            {wearCount} {wearCount === 1 ? "wear" : "wears"}
                          </span>
                        </div>

                        <h3 className="watch-title">{watch.model}</h3>

                        <p className="watch-meta-line">
                          {[watch.caseSize, watch.movement].filter(Boolean).join(" · ")}
                        </p>

                        <div className="watch-actions">
                          <button
                            type="button"
                            className={`btn btn-wear${isToday ? " is-active" : ""}`}
                            aria-pressed={isToday}
                            onClick={() =>
                              requireAuth(() => {
                                if (isToday) removeEntry(todayKey);
                                else saveWatchForDate(todayKey, watch.id);
                              }, "Create an account or sign in before logging which watch you are wearing today.")
                            }
                          >
                            {isToday ? "Wearing Today ✓" : "Wear Today"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="empty-state-msg">No watches match your current filter or search.</p>
            )}
          </div>
        </section>

        <section id="history" className="section section-alt">
          <div className="container">
            <div className="section-head">
              <div>
                <p className="eyebrow">Wrist-Time Log</p>
                <h2 className="section-title">Wearing History</h2>
                <p className="section-subtitle">
                  Track past days, see your rotation balance, and adjust entries anytime.
                </p>
              </div>

              <form
                className="backdate-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!backdateDate || !backdateWatchId) return;
                  requireAuth(() => {
                    saveWatchForDate(backdateDate, backdateWatchId);
                  }, "Create an account or sign in before logging a watch entry.");
                }}
              >
                <input
                  type="date"
                  className="input"
                  value={backdateDate}
                  onChange={(e) => setBackdateDate(e.target.value)}
                  required
                />
                <select
                  className="input"
                  value={backdateWatchId}
                  onChange={(e) => setBackdateWatchId(e.target.value)}
                  required
                >
                  <option value="" disabled>
                    Select watch...
                  </option>
                  {watches.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.brand} {w.model}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary btn-sm">
                  Log Date
                </button>
              </form>
            </div>

            <div className="history-layout">
              <div className="panel">
                <div className="panel-head">
                  <h3 className="panel-title">Recent Entries</h3>
                  <span className="panel-count">
                    {user ? sortedDates.length : 0}{" "}
                    {(user ? sortedDates.length : 0) === 1 ? "day" : "days"}
                  </span>
                </div>
                <div className="history-list">
                  {!user ? (
                    <p className="empty-state-msg">
                      Sign in or create an account to view and save your wearing history.
                    </p>
                  ) : sortedDates.length === 0 ? (
                    <p className="empty-state-msg">
                      No wearing history recorded yet. Pick today&rsquo;s watch above to start.
                    </p>
                  ) : (
                    sortedDates.map((dateKey) => {
                      const entry = history[dateKey];
                      const w = watchMap.get(entry.watchId);
                      const label = w ? `${w.brand} ${w.model}` : entry.watchLabel;
                      return (
                        <div key={dateKey} className="history-item">
                          <WatchImage
                            src={w ? w.image : FALLBACK_IMG}
                            alt={label}
                            className="history-thumb"
                          />
                          <div className="history-info">
                            <div className="history-watch">{label}</div>
                            <div className="history-date">{formatDateDisplay(dateKey)}</div>
                          </div>
                          {dateKey === todayKey && (
                            <span className="history-today-pill">Today</span>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Delete entry for ${dateKey}`}
                            title="Remove entry"
                            onClick={() => removeEntry(dateKey)}
                          >
                            &times;
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <h3 className="panel-title">Rotation Breakdown</h3>
                  <span className="panel-count">All time</span>
                </div>
                <div className="rotation-chart">
                  {!user || totalRotationWears === 0 ? (
                    <p className="empty-state-msg">
                      Wear counts will appear here as you log watches.
                    </p>
                  ) : (
                    Object.entries(counts)
                      .sort((a, b) => b[1] - a[1])
                      .map(([watchId, count]) => {
                        const w = watchMap.get(watchId);
                        const name = w ? `${w.brand} ${w.model}` : watchId;
                        const pct = Math.round((count / totalRotationWears) * 100);
                        return (
                          <div key={watchId} className="rotation-row">
                            <div className="rotation-label-row">
                              <span className="rotation-name">{name}</span>
                              <span className="rotation-val">
                                {count} ({pct}%)
                              </span>
                            </div>
                            <div className="rotation-track">
                              <div className="rotation-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="backup" className="section">
          <div className="container">
            <div className="backup-card">
              <div className="backup-copy">
                <p className="eyebrow">Portable Data</p>
                <h2 className="section-title">Export &amp; Restore History</h2>
                <p className="section-subtitle">
                  Your daily selections are saved privately to your account in MongoDB. Export a
                  JSON snapshot anytime to back it up or restore it in one click.
                </p>
              </div>

              <div className="backup-actions">
                <button type="button" className="btn btn-primary" onClick={handleExport}>
                  Export Wearing History (.json)
                </button>

                <label className="btn btn-outline file-btn" htmlFor="import-json-input">
                  Restore from JSON File
                  <input
                    type="file"
                    id="import-json-input"
                    accept="application/json,.json"
                    hidden
                    onChange={handleImportChange}
                  />
                </label>

                <div className="import-mode-row">
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="import-mode"
                      value="merge"
                      checked={importMode === "merge"}
                      onChange={() => setImportMode("merge")}
                    />
                    <span>Merge with existing history</span>
                  </label>
                  <label className="radio-label">
                    <input
                      type="radio"
                      name="import-mode"
                      value="replace"
                      checked={importMode === "replace"}
                      onChange={() => setImportMode("replace")}
                    />
                    <span>Replace existing history</span>
                  </label>
                </div>

                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={handleClearHistory}
                >
                  Clear Account Wearing History
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <p className="footer-brand">
            Chrono<span>Log</span> &mdash; Personal Watch Archive
          </p>
          <p className="footer-note">
            Master catalog lives in <code>src/data/watches.json</code>. Wearing history is saved in
            MongoDB.
          </p>
        </div>
      </footer>

      {authModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuthModalOpen(false);
          }}
        >
          <div className="modal-card">
            <button
              type="button"
              className="modal-close"
              aria-label="Close modal"
              onClick={() => setAuthModalOpen(false)}
            >
              &times;
            </button>

            <p className="eyebrow">Your Account</p>
            <h2 className="modal-title" id="auth-modal-title">
              Sign in to log your watches
            </h2>
            <p className="modal-subtitle">{authSubtitle}</p>

            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                className={`auth-tab${authMode === "register" ? " is-active" : ""}`}
                role="tab"
                aria-selected={authMode === "register"}
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
              >
                Create Account
              </button>
              <button
                type="button"
                className={`auth-tab${authMode === "login" ? " is-active" : ""}`}
                role="tab"
                aria-selected={authMode === "login"}
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
              >
                Sign In
              </button>
            </div>

            <form className="auth-form" onSubmit={handleAuthSubmit} noValidate>
              {authMode === "register" && (
                <div className="field">
                  <label htmlFor="auth-name-input">Name</label>
                  <input
                    type="text"
                    id="auth-name-input"
                    className="input input-block"
                    placeholder="Your name"
                    autoComplete="name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="field">
                <label htmlFor="auth-email-input">Email</label>
                <input
                  type="email"
                  id="auth-email-input"
                  className="input input-block"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="auth-password-input">Password</label>
                <input
                  type="password"
                  id="auth-password-input"
                  className="input input-block"
                  placeholder={authMode === "register" ? "At least 8 characters" : "Your password"}
                  autoComplete={authMode === "register" ? "new-password" : "current-password"}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  required
                />
              </div>

              {authError && <p className="auth-error">{authError}</p>}

              <button
                type="submit"
                className="btn btn-primary btn-block"
                disabled={authSubmitting}
              >
                {authSubmitting
                  ? authMode === "register"
                    ? "Creating..."
                    : "Signing in..."
                  : authMode === "register"
                    ? "Create Account"
                    : "Sign In"}
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="toast-container" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.isError ? " is-error" : ""}`}>
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
