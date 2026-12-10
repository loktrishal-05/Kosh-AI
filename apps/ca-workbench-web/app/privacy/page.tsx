import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "../../components/LegalDocument";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Plain-English privacy notice for Kosh AI covering demo data, browser storage, Postgres tenant isolation, AI processing, and DPDP Act 2023 requests.",
};

const SECTIONS: readonly LegalSection[] = [
  {
    id: "data-handled",
    heading: "What data Kosh AI handles",
    paragraphs: [
      "Kosh AI handles only the records needed to show the workbench, check books and compliance figures, and keep signed-in tenant records separate.",
      "Saving to your account is off by default. If you turn it on, Kosh AI stores the latest reconciliation results, tracked notice details, invoices you add to the MSME tracker, or cash forecast assumptions and the applied-plan setting in your signed-in workspace. The saved copies stay there until deleted. Use Delete saved copy on the relevant page to remove a copy from the server.",
    ],
    bullets: [
      "Demo data: generated sample clients, bills, and workspace figures used in the evaluation and sandbox views.",
      "Files read in the browser: CSV bank statements, notebook files, and bill text or images you open are read in your browser tab and sent to the API only when you submit them for parsing, conversion, extraction, or saving.",
      "Session data in the browser tab: when you sign in, your session token and user profile are kept in browser tab storage (sessionStorage), alongside UI preferences such as language, theme, and sidebar state in localStorage.",
      "Postgres tenant data for signed-in users: account credentials (username, display name, role, and salted scrypt password hash), saved books and entries, staged Tally batches, learned payee aliases, Tally bridge records, and sealed GST portal session state when configured, isolated per tenant with PostgreSQL row-level security.",
      "Audit log: an append-only, hash-chained log of significant tenant events (such as account creation, reconciliation runs, books updates, Tally approvals, and simulated filing approvals).",
    ],
  },
  {
    id: "not-done",
    heading: "What Kosh AI does not do",
    paragraphs: [
      "Kosh AI is a review and preparation tool, not a data broker or an autonomous filing agent.",
    ],
    bullets: [
      "No sale of data: we do not sell, rent, or trade user or client data to third parties or advertisers.",
      "No filing on your behalf: Kosh AI never files returns with GSTN or the Income Tax portal, moves money, or posts to Tally on its own. Filing in this build is simulated and requires human review and OTP approval.",
    ],
  },
  {
    id: "ai-processing",
    heading: "Use of AI (Ask Kosh and optional draft assist)",
    paragraphs: [
      "When you use Ask Kosh, your question, selected language, and the sanitized figures and labels currently displayed on your screen may be sent to a hosted model provider to phrase a short explanation. In the hosted deployment, the provider is Groq.",
      "Ask Kosh does not send personal names or account credentials to the model provider, and does not log questions or write them to the database or audit log. If the model is unavailable or introduces any figure not on screen, built-in rules answer locally.",
      "On authenticated Tally routes where server-side AI assist is enabled, submitted transaction sentences, unclear bank-row narrations, or bill text/photos may be sent to the configured model provider strictly to propose draft fields, which deterministic code re-validates.",
    ],
  },
  {
    id: "dpdp-rights",
    heading: "Your rights under India's DPDP Act, 2023",
    paragraphs: [
      "Under India's Digital Personal Data Protection (DPDP) Act, 2023, you can ask for access to personal data associated with your account, request correction or updating of inaccurate details, or request deletion (subject to statutory retention or tamper-evident audit-log integrity requirements), as well as withdraw consent or raise a grievance.",
      "How to ask for access, correction or deletion: write to [contact email to be set] with your workspace username or tenant identifier and what you need.",
    ],
  },
  {
    id: "retention",
    heading: "Retention",
    paragraphs: [
      "Shared demo workspace data and sandbox records may be reset or cleared at any time without notice.",
      "Browser tab session data clears when you sign out or end the browser tab session. Signed-in tenant records remain in Postgres while the tenant workspace is active; voided book lines and hash-chained audit events are append-only until the tenant workspace is decommissioned.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      eyebrow="KOSH AI · PRIVACY NOTICE"
      title="Privacy"
      summary="How Kosh AI handles demo records, browser files, signed-in tenant workspaces, and AI-assisted explanations."
      siblingHref="/terms"
      siblingLabel="Read terms"
      sections={SECTIONS}
    />
  );
}
