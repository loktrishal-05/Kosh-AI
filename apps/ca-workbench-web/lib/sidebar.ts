export const SIDEBAR_KEY = "kosh-sidebar";
export const GROUPS_KEY = "kosh-nav-groups";

export type NavId =
  | "clients" | "importData" | "gstr2bMatch" | "deadlines" | "notices" | "msmePayments" | "vendorRisk" | "cashForecast" | "discounting"
  | "notebook" | "summary" | "statements" | "ledgers" | "journal" | "checks" | "myBooks"
  | "tallyEntry" | "bankImport" | "approvals" | "tallySetup" | "connection"
  | "owner" | "impact" | "auditTrail";
export type GroupId = "groupOverview" | "groupCompliance" | "groupCash" | "groupAccounting" | "groupTally" | "groupInsights";
export type NavItem = { href: string; id: NavId };
export const NAV_GROUPS: { id: GroupId; items: NavItem[] }[] = [
  { id: "groupOverview", items: [{ href: "/", id: "clients" }, { href: "/import", id: "importData" }, { href: "/reconcile", id: "gstr2bMatch" }] },
  { id: "groupCompliance", items: [{ href: "/compliance/calendar", id: "deadlines" }, { href: "/compliance/notices", id: "notices" }, { href: "/compliance/msme", id: "msmePayments" }, { href: "/vendors", id: "vendorRisk" }] },
  { id: "groupCash", items: [{ href: "/cash/forecast", id: "cashForecast" }, { href: "/cash/discounting", id: "discounting" }] },
  { id: "groupAccounting", items: [{ href: "/books", id: "notebook" }, { href: "/books/summary", id: "summary" }, { href: "/books/statements", id: "statements" }, { href: "/books/ledgers", id: "ledgers" }, { href: "/books/journal", id: "journal" }, { href: "/books/checks", id: "checks" }, { href: "/books/saved", id: "myBooks" }] },
  { id: "groupTally", items: [{ href: "/tally", id: "tallyEntry" }, { href: "/tally/bank", id: "bankImport" }, { href: "/tally/approvals", id: "approvals" }, { href: "/tally/setup", id: "tallySetup" }, { href: "/tally/connection", id: "connection" }] },
  { id: "groupInsights", items: [{ href: "/owner", id: "owner" }, { href: "/impact", id: "impact" }, { href: "/audit", id: "auditTrail" }] },
];

/** Exactly one destination is current. A client record keeps "Clients" lit; "/books" and "/tally" match only themselves so each sub-page lights its own entry. */
export function isNavActive(path: string, href: string): boolean {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return clean === href || (href === "/" && clean.startsWith("/clients/")) || (href === "/owner" && clean.startsWith("/owner/"));
}

/** The group that holds the current page, so it can open itself. */
export function groupOf(path: string): GroupId | undefined {
  return NAV_GROUPS.find(group => group.items.some(item => isNavActive(path, item.href)))?.id;
}

export function initials(name: string): string {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]);
  return (letters.join("") || "?").toUpperCase();
}

/** Remembered collapse choice; storage can throw or be empty, and the default is open. */
export function readCollapsed(storage: Pick<Storage, "getItem"> | undefined): boolean {
  try { return storage?.getItem(SIDEBAR_KEY) === "collapsed"; } catch { return false; }
}
export function writeCollapsed(storage: Pick<Storage, "setItem"> | undefined, collapsed: boolean): void {
  try { storage?.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "open"); } catch {}
}

/** Which groups the user has folded away. Default: none; the current page's group is always shown open. */
export function readClosedGroups(storage: Pick<Storage, "getItem"> | undefined): GroupId[] {
  try {
    const parsed = JSON.parse(storage?.getItem(GROUPS_KEY) ?? "[]");
    const known = new Set<string>(NAV_GROUPS.map(group => group.id));
    return Array.isArray(parsed) ? parsed.filter((id): id is GroupId => typeof id === "string" && known.has(id)) : [];
  } catch { return []; }
}
export function writeClosedGroups(storage: Pick<Storage, "setItem"> | undefined, closed: GroupId[]): void {
  try { storage?.setItem(GROUPS_KEY, JSON.stringify(closed)); } catch {}
}
