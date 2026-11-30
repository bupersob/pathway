"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Award, BarChart3, BookOpen, Home, LayoutGrid, Menu, MessageSquare, Sun, X } from "lucide-react";
import { useStore } from "@/lib/store";

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#37352f" />
      <circle cx="7" cy="16.5" r="2.2" fill="#fff" />
      <circle cx="17" cy="7.5" r="2.2" fill="#fff" />
      <path d="M7 14.3V11a3 3 0 0 1 3-3h4.8" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/interview", label: "AI interview", icon: MessageSquare },
  { href: "/plan", label: "Course planner", icon: LayoutGrid },
  { href: "/credits", label: "AP credit", icon: Award },
  { href: "/courses", label: "Course data", icon: BarChart3 },
];
const MORE = [
  { href: "/summer", label: "Summer options", icon: Sun },
  { href: "/sources", label: "How it works", icon: BookOpen },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const s = useStore();
  useEffect(() => setOpen(false), [path]);

  const counts: Record<string, string | undefined> = {
    "/plan": s.activeIssues.filter((i) => i.level === "error").length ? `${s.activeIssues.filter((i) => i.level === "error").length} to fix` : s.schedules.length > 1 ? `${s.schedules.length} plans` : undefined,
    "/credits": s.decisions.length ? String(s.decisions.length) : undefined,
  };

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="topbar">
        <button className="btn ghost sm" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu /></button>
        <Link href="/" className="brand" style={{ padding: 0 }}><BrandMark /> Pathway</Link>
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Main navigation">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Link href="/" className="brand"><BrandMark /> Pathway</Link>
          {open && <button className="btn ghost sm" onClick={() => setOpen(false)} aria-label="Close navigation"><X /></button>}
        </div>
        <nav className="nav">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
              <Icon aria-hidden="true" /> {label}
              {counts[href] && <span className="count">{counts[href]}</span>}
            </Link>
          ))}
          <div className="nav-label">More</div>
          {MORE.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon aria-hidden="true" /> {label}</Link>
          ))}
        </nav>
        {s.schedules.length > 0 && (
          <>
            <div className="nav-label">Your plans</div>
            {s.schedules.map((x) => (
              <Link key={x.id} href="/plan" className="plan-link" aria-current={path === "/plan" && x.id === s.active?.id ? "true" : undefined} onClick={() => s.set({ activeId: x.id })}>{x.name}</Link>
            ))}
          </>
        )}
        <div className="sidebar-foot">
          <span className="ai-pill" title={s.ai ? "Interview and plan questions use Google Gemini" : "No AI key is set, so the interview uses guided questions"}>
            <span className={`dot ${s.ai ? "on" : ""}`} aria-hidden="true" />
            {s.ai === undefined ? "Checking AI…" : s.ai ? "AI advisor on (Gemini)" : "Guided mode (no AI key)"}
          </span>
          {s.hydrated && (s.profile.majorSlug || s.messages.length > 0) && (confirming ? (
            <span>Clear your answers and plan from this browser?{" "}
              <button className="linkish" onClick={() => { s.reset(); setConfirming(false); }}>Clear</button>{" · "}
              <button className="linkish" onClick={() => setConfirming(false)}>Keep</button>
            </span>
          ) : (
            <button className="linkish" onClick={() => setConfirming(true)}>Start over</button>
          ))}
          <span>Student project. Not affiliated with or endorsed by UT Austin.</span>
        </div>
      </aside>
      <main className="main" id="main" tabIndex={-1}>{children}</main>
    </div>
  );
}
