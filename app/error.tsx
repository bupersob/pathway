"use client";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="page">
      <h1 style={{ fontSize: 28 }}>Something went wrong</h1>
      <p className="lead">Pathway hit an error while showing this page. Your saved plans may contain data it could not read.</p>
      <p className="tiny">{error.message}</p>
      <div className="btn-row">
        <button className="btn" onClick={() => reset()}>Try again</button>
        <button className="btn primary" onClick={() => { try { window.localStorage.removeItem("pathway:v1"); } catch { /* ignore */ } window.location.href = "/"; }}>Clear saved data and start over</button>
      </div>
    </div>
  );
}
