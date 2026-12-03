"use client";
import { useEffect, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fraunces, Instrument_Sans, Noto_Sans_Devanagari, Noto_Sans_Kannada } from "next/font/google";
import { currentSession, endSession, type SessionUser } from "../lib/session";
import { NAV_GROUPS, groupOf, initials, isNavActive, readClosedGroups, readCollapsed, writeClosedGroups, writeCollapsed, type GroupId, type NavId } from "../lib/sidebar";
import { useWorkbenchLanguage } from "../lib/assistantContext";
import { WORKBENCH } from "../lib/workbenchText";
import { CommandPalette } from "./app/CommandPalette";
import {
  ArchiveIcon, BankIcon, BellIcon, BooksIcon, BrandMark, CalendarIcon, CheckIcon, ChevronIcon, ClockIcon, CloseIcon, DashboardIcon, FileIcon, HistoryIcon, ImpactIcon, ListIcon, MatchIcon, MenuIcon, MoonIcon,
  OwnerIcon, PercentIcon, PieIcon, PlugIcon, ScaleIcon, SidebarIcon, SignOutIcon, SlidersIcon, StampIcon, SunIcon, TallyIcon, TrendIcon, UploadIcon, VendorIcon,
} from "./app/icons";

const display = Fraunces({ subsets: ["latin"], variable: "--f-display", axes: ["opsz", "SOFT"], display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--f-text", display: "swap" });
const hi = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--f-hi", display: "swap" });
const kn = Noto_Sans_Kannada({ subsets: ["kannada"], variable: "--f-kn", display: "swap" });

const ICONS: Record<NavId, () => ReactNode> = {
  clients: DashboardIcon, importData: UploadIcon, gstr2bMatch: MatchIcon, deadlines: CalendarIcon, notices: BellIcon, msmePayments: ClockIcon, vendorRisk: VendorIcon, cashForecast: TrendIcon, discounting: PercentIcon,
  notebook: BooksIcon, summary: PieIcon, statements: FileIcon, ledgers: ScaleIcon, journal: ListIcon, checks: CheckIcon, myBooks: ArchiveIcon,
  tallyEntry: TallyIcon, bankImport: BankIcon, approvals: StampIcon, tallySetup: SlidersIcon, connection: PlugIcon,
  owner: OwnerIcon, impact: ImpactIcon, auditTrail: HistoryIcon,
};
const PHONE = "(max-width: 900px)";

/** App chrome: collapsible left sidebar on desktop, a top bar with a slide-in drawer on phones. */
export function AppSidebar({ collapsed, onCollapsed }: { collapsed: boolean; onCollapsed: (value: boolean) => void }) {
  const path = usePathname(), router = useRouter(), { lang } = useWorkbenchLanguage(), t = WORKBENCH[lang];
  const [user, setUser] = useState<SessionUser | null>(null);
  const [dark, setDark] = useState(false);
  const [phone, setPhone] = useState(false), [open, setOpen] = useState(false);
  const [closed, setClosed] = useState<GroupId[]>([]);
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null), panel = useRef<HTMLElement>(null);
  const here = groupOf(path);

  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem("kosh-theme") === "dark"; } catch {}
    setDark(saved); document.documentElement.dataset.theme = saved ? "dark" : "light";
    const local = typeof localStorage === "undefined" ? undefined : localStorage;
    onCollapsed(readCollapsed(local)); setClosed(readClosedGroups(local));
    const query = window.matchMedia(PHONE), sync = () => setPhone(query.matches);
    sync(); query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => { const s = currentSession(); setUser(s ? (s.user ?? { name: "Signed in", role: "", demo: false }) : null); }, [path]);
  useEffect(() => { setOpen(false); setTip(null); }, [path]);
  useEffect(() => {
    if (!open) return;
    const away = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); menuButton.current?.focus(); } };
    document.addEventListener("keydown", away);
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => document.removeEventListener("keydown", away);
  }, [open]);
  useEffect(() => {      // keep the current page's link in view when the list scrolls
    panel.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [path, closed, collapsed]);

  function toggleTheme() {
    const next = !dark; setDark(next); document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem("kosh-theme", next ? "dark" : "light"); } catch {}
  }
  function toggleCollapsed() { onCollapsed(!collapsed); writeCollapsed(typeof localStorage === "undefined" ? undefined : localStorage, !collapsed); setTip(null); }
  function toggleGroup(id: GroupId) {
    const next = closed.includes(id) ? closed.filter(g => g !== id) : [...closed, id];
    setClosed(next); writeClosedGroups(typeof localStorage === "undefined" ? undefined : localStorage, next);
  }
  function signOut() { endSession(); setUser(null); router.replace("/signin"); }

  const slim = collapsed && !phone;          // the drawer on a phone always shows labels
  const hidden = phone && !open;             // an off-screen drawer must not be reachable by keyboard or screen reader
  const themeLabel = dark ? t.lightTheme : t.darkTheme;
  const tipFor = (label: string) => (slim ? label : undefined);
  // One floating label for the rail, positioned from the hovered or focused control, so a scrolling list can never clip it.
  function showTip(target: EventTarget | null) {
    const el = target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
    if (!slim || !el?.dataset.tip) return setTip(null);
    const box = el.getBoundingClientRect();
    setTip({ label: el.dataset.tip, top: Math.round(box.top + box.height / 2) });
  }

  return <>
    <style>{`:root{--f-display:${display.style.fontFamily};--f-text:${text.style.fontFamily};--f-hi:${hi.style.fontFamily};--f-kn:${kn.style.fontFamily}}`}</style>
    <div className="mobilebar">
      <button ref={menuButton} type="button" className="mobilebar-menu" aria-label={t.menuOpen} aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen(true)}><MenuIcon /></button>
      <Link className="brand" href="/"><BrandMark /><span className="brand-name">Kosh AI</span></Link>
    </div>
    {open && <button type="button" className="side-scrim" aria-label={t.menuClose} tabIndex={-1} onClick={() => setOpen(false)} />}
    <aside id="app-sidebar" ref={panel} className="sidebar" data-open={open} data-slim={slim} inert={hidden} aria-label={`Kosh AI · ${t.brandNote}`}
      onPointerOver={(event: PointerEvent) => showTip(event.target)} onPointerLeave={() => setTip(null)} onFocus={(event: FocusEvent) => showTip(event.target)} onBlur={() => setTip(null)}>
      <div className="side-top">
        {slim ? (
          <button type="button" className="side-iconbtn side-rail-toggle" aria-label={t.expandNav} aria-expanded={false} aria-controls="app-sidebar" data-tip={tipFor(t.expandNav)} onClick={toggleCollapsed}>
            <span className="side-rail-logo" aria-hidden="true"><BrandMark /></span>
            <span className="side-rail-icon" aria-hidden="true"><SidebarIcon collapsed={true} /></span>
          </button>
        ) : (
          <>
            <Link className="brand" href="/" aria-label="Kosh AI">
              <BrandMark />
              <span className="side-label brand-stack"><span className="brand-name">Kosh AI</span><span className="brand-note">{t.brandNote}</span></span>
            </Link>
            {phone
              ? <button type="button" className="side-iconbtn" aria-label={t.menuClose} onClick={() => { setOpen(false); menuButton.current?.focus(); }}><CloseIcon /></button>
              : <button type="button" className="side-iconbtn side-collapse" aria-label={t.collapseNav} aria-expanded={true} aria-controls="app-sidebar" data-tip={tipFor(t.collapseNav)} onClick={toggleCollapsed}><SidebarIcon collapsed={false} /></button>}
          </>
        )}
      </div>
      {user && <nav className="side-nav" aria-label={t.navigation}>{NAV_GROUPS.map(group => {
        const folded = closed.includes(group.id) && here !== group.id && !slim;     // the current page's group is never hidden, and the rail shows every icon
        const single = group.items.length === 1;
        return <div className="side-group" key={group.id} role="group" aria-labelledby={`side-${group.id}`}>
          {single
            ? <p className="side-heading" id={`side-${group.id}`}>{t[group.id]}</p>
            : <h2 className="side-heading side-heading-btn" id={`side-${group.id}`}><button type="button" aria-expanded={!folded} aria-controls={`side-list-${group.id}`} onClick={() => toggleGroup(group.id)}>
              <span>{t[group.id]}</span><span className="side-chevron" data-open={!folded}><ChevronIcon /></span></button></h2>}
          <div id={`side-list-${group.id}`} className="side-list" hidden={folded}>
            {group.items.map(({ href, id }) => { const Glyph = ICONS[id], label = t[id]; return <Link key={href} href={href} className="side-link" data-tip={tipFor(label)} aria-current={isNavActive(path, href) ? "page" : undefined}>
              <Glyph /><span className="side-label">{label}</span></Link>; })}
          </div>
        </div>;
      })}</nav>}
      <div className="side-foot">
        <CommandPalette lang={lang} variant="side" slim={slim} />
        <button type="button" className="side-link side-action" aria-label={`${t.theme}: ${themeLabel}`} aria-pressed={dark} data-tip={tipFor(themeLabel)} onClick={toggleTheme}>{dark ? <SunIcon /> : <MoonIcon />}<span className="side-label">{themeLabel}</span></button>
        {user && <div className="side-user">
          <span className="side-avatar" aria-hidden="true">{initials(user.name)}</span>
          <span className="side-label side-who"><strong>{user.name}</strong><small>{[user.role, user.demo ? t.demoTag : ""].filter(Boolean).join(" · ")}</small></span>
          <button type="button" className="side-iconbtn" aria-label={t.signOut} data-tip={tipFor(t.signOut)} onClick={signOut}><SignOutIcon /></button>
        </div>}
      </div>
      {slim && tip && <div className="side-tip" role="presentation" style={{ top: tip.top }}>{tip.label}</div>}
    </aside>
  </>;
}
