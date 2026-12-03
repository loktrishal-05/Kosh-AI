import type { ReactNode } from "react";

/** One drawn set: 20px grid, 1.75 stroke, round caps. Decorative; the label next to each carries the name. */
function Icon({ children }: { children: ReactNode }) {
  return <svg className="icon" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>;
}

export const ClientsIcon = () => <Icon><circle cx="7.5" cy="7" r="2.75" /><path d="M2.5 16.25c.4-2.6 2.4-4 5-4s4.6 1.4 5 4" /><path d="M13 4.6a2.7 2.7 0 0 1 0 4.9M14.2 12.5c1.9.4 3 1.7 3.3 3.75" /></Icon>;
export const BooksIcon = () => <Icon><path d="M4.5 3.5h8.25a1.75 1.75 0 0 1 1.75 1.75v11.25H6.25A1.75 1.75 0 0 1 4.5 14.75V3.5Z" /><path d="M4.5 14.75a1.75 1.75 0 0 1 1.75-1.75h8.25M7.5 6.5h4" /></Icon>;
export const TallyIcon = () => <Icon><path d="M5 2.75h10v14.5l-2.5-1.5-2.5 1.5-2.5-1.5L5 17.25V2.75Z" /><path d="M7.75 7h4.5M7.75 10h4.5" /></Icon>;
export const OwnerIcon = () => <Icon><path d="M3 8.25 4.4 3.75h11.2L17 8.25" /><path d="M3 8.25a2.33 2.33 0 0 0 4.67 0 2.33 2.33 0 0 0 4.66 0 2.33 2.33 0 0 0 4.67 0" /><path d="M4.25 10.5v6.75h11.5V10.5M8.25 17.25v-3.5h3.5v3.5" /></Icon>;
export const ImpactIcon = () => <Icon><path d="M3 16.5h14" /><path d="M5.25 16.5V10.5M10 16.5V4.5M14.75 16.5V8" /></Icon>;
export const SearchIcon = () => <Icon><circle cx="9" cy="9" r="5.25" /><path d="m13 13 3.75 3.75" /></Icon>;
export const SunIcon = () => <Icon><circle cx="10" cy="10" r="3.25" /><path d="M10 2.5v1.75M10 15.75v1.75M2.5 10h1.75M15.75 10h1.75M4.7 4.7l1.25 1.25M14.05 14.05l1.25 1.25M4.7 15.3l1.25-1.25M14.05 5.95l1.25-1.25" /></Icon>;
export const MoonIcon = () => <Icon><path d="M16.25 11.6A6.5 6.5 0 0 1 8.4 3.75a6.5 6.5 0 1 0 7.85 7.85Z" /></Icon>;
export const SignOutIcon = () => <Icon><path d="M8 3.5H5.25A1.75 1.75 0 0 0 3.5 5.25v9.5c0 .97.78 1.75 1.75 1.75H8" /><path d="M12.5 6.5 16 10l-3.5 3.5M16 10H8" /></Icon>;
export const BrandMark = () => (
  <svg className="brand-svg" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="var(--ink, #1D2421)" />
    <path d="M11 8v16M11 16l9-8M13.5 14l7 10" stroke="var(--ground, #F4EEE1)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <circle cx="24.5" cy="8.5" r="3" fill="var(--accent, #BC3A22)" />
  </svg>
);

export const MenuIcon = () => <Icon><path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" /></Icon>;
export const CloseIcon = () => <Icon><path d="m5 5 10 10M15 5 5 15" /></Icon>;
export const SidebarIcon = ({ collapsed }: { collapsed: boolean }) => (
  <Icon>
    <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
    <path d="M7.5 3.5v13" />
    {collapsed ? <path d="m11 8 2.25 2L11 12" /> : <path d="m13.25 8-2.25 2 2.25 2" />}
  </Icon>
);
export const ShieldIcon = () => <Icon><path d="M10 2.75 16 5v4.6c0 3.5-2.3 6-6 7.65-3.7-1.65-6-4.15-6-7.65V5l6-2.25Z" /><path d="m7.5 9.9 1.8 1.8 3.2-3.5" /></Icon>;
export const DashboardIcon = () => <Icon><rect x="3" y="3" width="6" height="7.5" rx="1.5" /><rect x="11" y="3" width="6" height="4" rx="1.5" /><rect x="11" y="9.5" width="6" height="7.5" rx="1.5" /><rect x="3" y="12.5" width="6" height="4.5" rx="1.5" /></Icon>;
export const CalendarIcon = () => <Icon><rect x="3" y="4.25" width="14" height="12.5" rx="2" /><path d="M3 8.25h14M7 2.75v3M13 2.75v3" /><path d="M7 11.5h.01M10 11.5h.01M13 11.5h.01M7 14h.01M10 14h.01" /></Icon>;
export const ClockIcon = () => <Icon><circle cx="10" cy="10" r="7" /><path d="M10 5.75V10l2.75 1.75" /></Icon>;
export const VendorIcon = () => <Icon><path d="M10 2.75 16 5v4.6c0 3.5-2.3 6-6 7.65-3.7-1.65-6-4.15-6-7.65V5l6-2.25Z" /><path d="M10 7.25v3.25M10 13h.01" /></Icon>;
export const PieIcon = () => <Icon><circle cx="10" cy="10" r="7" /><path d="M10 3v7h7" /><path d="m10 10-4.95 4.95" /></Icon>;
export const FileIcon = () => <Icon><path d="M5 2.75h6.5L15.75 7v10.25H5V2.75Z" /><path d="M11.25 2.75V7h4.5M7.75 10.5h5M7.75 13.5h5" /></Icon>;
export const ScaleIcon = () => <Icon><path d="M10 3.5v13M6 16.5h8M3.5 6.5h13" /><path d="m3.5 6.5-2 5.25a2.5 2.5 0 0 0 4 0l-2-5.25ZM16.5 6.5l-2 5.25a2.5 2.5 0 0 0 4 0l-2-5.25Z" transform="translate(.5 0)" /></Icon>;
export const ListIcon = () => <Icon><path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9" /><path d="M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01" /></Icon>;
export const CheckIcon = () => <Icon><circle cx="10" cy="10" r="7" /><path d="m6.9 10.2 2.2 2.2 4-4.4" /></Icon>;
export const ArchiveIcon = () => <Icon><rect x="2.75" y="3.5" width="14.5" height="4" rx="1.25" /><path d="M4 7.5v7.75c0 .7.55 1.25 1.25 1.25h9.5c.7 0 1.25-.55 1.25-1.25V7.5M8 11h4" /></Icon>;
export const BankIcon = () => <Icon><path d="M2.75 8 10 3.25 17.25 8M4 8.5h12M5.5 8.5v6M8.75 8.5v6M11.25 8.5v6M14.5 8.5v6M3.5 16.5h13" /></Icon>;
export const StampIcon = () => <Icon><rect x="4" y="3.5" width="12" height="13.5" rx="2" /><path d="M7.5 3.5V2.75h5v.75M7.25 9.5l1.7 1.7 3.8-4M7.25 14h5.5" /></Icon>;
export const SlidersIcon = () => <Icon><path d="M3.5 6h5.5M13 6h3.5M3.5 14h2M9 14h7.5" /><circle cx="11" cy="6" r="2" /><circle cx="7" cy="14" r="2" /></Icon>;
export const PlugIcon = () => <Icon><path d="M7.25 2.75v3.5M12.75 2.75v3.5M5 6.25h10v2.5a5 5 0 0 1-10 0v-2.5ZM10 13.75v3.5" /></Icon>;
export const HistoryIcon = () => <Icon><path d="M3.25 10a6.75 6.75 0 1 0 2-4.8L3.25 7.25" /><path d="M3.25 3.5v3.75H7M10 6.5V10l2.5 1.5" /></Icon>;
export const ChevronIcon = () => <Icon><path d="m6 8 4 4 4-4" /></Icon>;
export const BellIcon = () => <Icon><path d="M5 8.25a5 5 0 0 1 10 0c0 4 1.5 5.25 1.5 5.25h-13S5 12.25 5 8.25Z" /><path d="M8.5 16.5a1.75 1.75 0 0 0 3 0" /></Icon>;
export const TrendIcon = () => <Icon><path d="M3 16.5h14M3.5 12.5l4-4 3 3 6-6.25" /><path d="M12.5 5.25h4v4" /></Icon>;
export const PercentIcon = () => <Icon><path d="m15.5 4.5-11 11" /><circle cx="6" cy="6" r="2" /><circle cx="14" cy="14" r="2" /></Icon>;
export const UploadIcon = () => <Icon><path d="M10 13V3.5M6.5 7 10 3.5 13.5 7" /><path d="M3.5 12.5v2.25c0 .97.78 1.75 1.75 1.75h9.5c.97 0 1.75-.78 1.75-1.75V12.5" /></Icon>;
export const MatchIcon = () => <Icon><path d="M3 6.5h11M11 3.5l3 3-3 3" /><path d="M17 13.5H6M9 10.5l-3 3 3 3" /></Icon>;
