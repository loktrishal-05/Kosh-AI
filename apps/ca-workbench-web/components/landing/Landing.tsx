"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { clients } from "../../lib/mock";
import { priorityScore } from "../../lib/priority";
import { beatAt, shouldLoadHeroFilm, type ConnectionHint } from "../../lib/heroFrames";
import { LAND, LAND_LANGS, type LandLang } from "../../lib/landingText";
import "./landing.css";

const REPO = "https://github.com/loktrishal-05/Kosh-AI";
const FILM = "/media/hero-film.mp4";
const POSTER = "/media/hero-poster.webp";
/** Measured figures behind the proof row; their sources are spelled out in `proofNote`. */
const PROOF = [1116, 3, 137, 3];

function KMark() {
  return (
    <svg className="kw-mark" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="var(--ink)" />
      <path d="M11 8v16M11 16l9-8M13.5 14l7 10" stroke="var(--ground)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <circle cx="24.5" cy="8.5" r="3" fill="var(--accent)" />
    </svg>
  );
}

function useLanguage(): [LandLang, (l: LandLang) => void] {
  const [lang, setLang] = useState<LandLang>("en");
  useEffect(() => {
    try { const saved = localStorage.getItem("kw-lang"); if (saved === "hi" || saved === "kn" || saved === "en") setLang(saved); } catch { /* storage blocked */ }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("kw-lang", lang); } catch { /* storage blocked */ }
    document.documentElement.lang = lang;
  }, [lang]);
  return [lang, setLang];
}

/** The film plays only when motion is welcome and the connection can afford it; otherwise the final frame stands in. */
function useFilmAllowed(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const conn = (navigator as Navigator & { connection?: ConnectionHint }).connection;
    const update = () => setAllowed(!reduce.matches && shouldLoadHeroFilm(conn));
    update();
    reduce.addEventListener("change", update);
    return () => reduce.removeEventListener("change", update);
  }, []);
  return allowed;
}

export function Landing() {
  const [lang, setLang] = useLanguage();
  const t = LAND[lang];
  const filmAllowed = useFilmAllowed();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [beat, setBeat] = useState(0);
  const film = useRef<HTMLVideoElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const dash = useMemo(() => {
    const ranked = [...clients].sort((a, b) => priorityScore(b) - priorityScore(a));
    return {
      kpis: [clients.length, clients.filter(c => c.readyToFile).length, clients.filter(c => c.exceptions > 0).length, clients.reduce((n, c) => n + c.exceptions, 0)],
      rows: ranked.slice(0, 4),
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); } };
    const onWide = () => { if (window.innerWidth >= 960) setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onWide);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("resize", onWide); };
  }, [menuOpen]);

  const toggleFilm = () => {
    const v = film.current;
    if (!v) return;
    if (v.paused) { if (v.ended) v.currentTime = 0; void v.play().catch(() => setPlaying(false)); } else v.pause();
  };

  const links = [
    { href: "#flow", label: t.navFlow },
    { href: "#product", label: t.navProduct },
    { href: "#proof", label: t.navProof },
  ];
  const languages = (
    <div className="kw-lang" role="group" aria-label={t.languageLabel}>
      {LAND_LANGS.map(l => <button key={l.code} type="button" lang={l.code} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.label}</button>)}
    </div>
  );

  return (
    <div className="kw" lang={lang}>
      <a className="kw-skip" href="#kw-main">{t.skip}</a>

      <header className={scrolled ? "kw-nav kw-nav-scrolled" : "kw-nav"}>
        <div className="kw-nav-in">
          <Link className="kw-brand" href="/welcome" aria-label={t.homeLabel}><KMark /><span>Kosh AI</span></Link>
          <nav className="kw-links" aria-label={t.navLabel}>
            {links.map(l => <a key={l.href} href={l.href}>{l.label}</a>)}
            <a href={REPO} rel="noopener noreferrer">{t.code}</a>
          </nav>
          <div className="kw-nav-r">
            {languages}
            <Link className="kw-btn kw-btn-quiet" href="/signin">{t.signIn}</Link>
            <Link className="kw-btn kw-btn-primary" href="/signin">{t.demo}</Link>
          </div>
          <button ref={menuButton} type="button" className="kw-menu-btn" aria-expanded={menuOpen} aria-controls="kw-menu" onClick={() => setMenuOpen(o => !o)}>
            <span className="kw-burger" aria-hidden="true" data-open={menuOpen || undefined}><i /><i /></span>{t.menu}
          </button>
        </div>
        <div id="kw-menu" className="kw-menu" hidden={!menuOpen}>
          <nav aria-label={t.navLabel}>
            {links.map(l => <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)}>{l.label}</a>)}
            <a href={REPO} rel="noopener noreferrer">{t.code}</a>
          </nav>
          {languages}
          <div className="kw-menu-cta">
            <Link className="kw-btn kw-btn-quiet" href="/signin">{t.signIn}</Link>
            <Link className="kw-btn kw-btn-primary" href="/signin">{t.demo}</Link>
          </div>
        </div>
      </header>

      <main id="kw-main" tabIndex={-1}>
        <section className="kw-hero" aria-labelledby="kw-h1">
          <div className="kw-hero-text">
            <h1 id="kw-h1"><span>{t.h1a}</span> <em>{t.h1b}</em></h1>
            <p className="kw-lede">{t.lede}</p>
            <div className="kw-cta">
              <Link className="kw-btn kw-btn-primary kw-btn-lg" href="/signin">{t.demo}</Link>
              <a className="kw-btn kw-btn-quiet kw-btn-lg" href="#flow">{t.navFlow}</a>
            </div>
          </div>
          <figure className="kw-film">
            {filmAllowed
              ? <video ref={film} src={FILM} poster={POSTER} autoPlay muted playsInline preload="auto" aria-label={t.filmLabel}
                  onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setBeat(t.beats.length - 1); }}
                  onTimeUpdate={e => setBeat(beatAt(e.currentTarget.currentTime, e.currentTarget.duration, t.beats.length))} />
              // eslint-disable-next-line @next/next/no-img-element -- static poster; next/image adds nothing for one pre-sized webp
              : <img src={POSTER} alt={t.posterLabel} width={1600} height={900} fetchPriority="high" />}
            <figcaption>
              <ol className="kw-beats">
                {t.beats.map((b, i) => <li key={i} aria-current={(filmAllowed ? beat === i : i === t.beats.length - 1) ? "step" : undefined}>{b}</li>)}
              </ol>
              {filmAllowed && <button type="button" className="kw-film-btn" onClick={toggleFilm}>{playing ? t.pause : t.play}</button>}
            </figcaption>
          </figure>
        </section>

        <section className="kw-statement" aria-label={t.navProduct}>
          <p>{t.statement}</p>
        </section>

        <section id="product" className="kw-rise" aria-labelledby="kw-rise-title">
          <div className="kw-wrap">
            <h2 id="kw-rise-title">{t.riseTitle}</h2>
            <p className="kw-sub">{t.riseBody}</p>
            <div className="kw-dash" role="img" aria-label={`${t.sandbox} ${dash.kpis.map((v, i) => `${v} ${t.kpi[i]}`).join(", ")}`}>
              <div className="kw-dash-bar"><KMark /><b>Kosh AI</b><span>{t.sandbox}</span></div>
              <div className="kw-kpis">{dash.kpis.map((v, i) => <div key={i} className="kw-kpi"><small>{t.kpi[i]}</small><strong>{v}</strong></div>)}</div>
              <div className="kw-rows">
                {dash.rows.map(c => (
                  <div key={c.id} className="kw-row">
                    <span>{c.businessName}<small>{c.gstin}</small></span>
                    <span className="kw-bar"><i style={{ width: `${Math.min(100, c.exceptions * 4)}%` }} /></span>
                    <b>{c.exceptions}</b>
                    <small>{t.due} {c.deadline}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="kw-agents" aria-labelledby="kw-agents-title">
          <div className="kw-wrap">
            <h2 id="kw-agents-title">{t.agentsTitle}</h2>
            <ol className="kw-agent-list">
              {t.agents.map((agent, i) => (
                <li className={i === t.agents.length - 1 ? "kw-agent kw-agent-human" : "kw-agent"} key={i}>
                  <h3>{agent.title}</h3><p>{agent.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="flow" className="kw-flow" aria-labelledby="kw-flow-title">
          <div className="kw-wrap">
            <h2 id="kw-flow-title">{t.flowTitle}</h2>
            <ol className="kw-steps">
              {t.steps.map((s, i) => <li key={i} className={i === 6 ? "kw-step kw-step-human" : "kw-step"}><span aria-hidden="true">{i + 1}</span>{s}</li>)}
            </ol>
          </div>
        </section>

        <section id="proof" className="kw-proof" aria-labelledby="kw-proof-title">
          <div className="kw-wrap">
            <h2 id="kw-proof-title">{t.proofTitle}</h2>
            <dl>{PROOF.map((n, i) => <div key={i}><dt>{n.toLocaleString("en-IN")}</dt><dd>{t.proof[i]}</dd></div>)}</dl>
            <p className="kw-note">{t.proofNote}</p>
          </div>
        </section>

        <section className="kw-close" aria-labelledby="kw-close-title">
          <div className="kw-stamp" aria-hidden="true"><KMark /></div>
          <h2 id="kw-close-title">{t.closeTitle}</h2>
          <p>{t.closeBody}</p>
          <div className="kw-cta">
            <Link className="kw-btn kw-btn-primary kw-btn-lg" href="/signin">{t.demo}</Link>
            <a className="kw-btn kw-btn-quiet kw-btn-lg" href={REPO} rel="noopener noreferrer">{t.code}</a>
          </div>
        </section>
      </main>

      <footer className="kw-foot">
        <div className="kw-wrap kw-foot-in">
          <span className="kw-brand kw-brand-sm"><KMark />Kosh AI</span>
          <span>{t.foot}</span>
          <nav aria-label="Legal"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><a href={REPO} rel="noopener noreferrer">GitHub</a></nav>
        </div>
      </footer>
    </div>
  );
}
