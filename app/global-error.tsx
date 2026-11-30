"use client";

export default function GlobalError({ error }: { error: Error }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 40, color: "#37352f" }}>
        <h1>Something went wrong</h1>
        <p>Pathway could not load. Saved data in this browser may be damaged. ({error.message})</p>
        <button onClick={() => { try { window.localStorage.removeItem("pathway:v1"); } catch { /* ignore */ } window.location.href = "/"; }}>Clear saved data and reload</button>
      </body>
    </html>
  );
}
