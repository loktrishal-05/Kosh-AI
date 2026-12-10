import type { Metadata } from "next";
import { LegalDocument, type LegalSection } from "../../components/LegalDocument";

export const metadata: Metadata = {
  title: "Terms",
  description: "Plain-English terms of use for Kosh AI covering simulated filing, human review, AI limits, and acceptable use.",
};

const SECTIONS: readonly LegalSection[] = [
  {
    id: "scope",
    heading: "Scope of Kosh AI",
    paragraphs: [
      "Kosh AI provides a pre-filing compliance, single-entry conversion, and Tally drafting workbench. The evaluation workspace uses generated demo data, and return filing workflows are simulated behind a human OTP approval gate.",
    ],
  },
  {
    id: "no-advice",
    heading: "Not tax, accounting, or legal advice",
    paragraphs: [
      "All calculations, GST/TDS/ITR classifications, due-date and late-fee estimates, MSME section 43B(h) indicators, cash forecasts, and converted books are informational drafts prepared for human review.",
      "A practising Chartered Accountant (CA) or qualified adviser must verify every figure and statutory reference against primary documents and current law before you rely on it or file a return.",
    ],
  },
  {
    id: "human-responsibility",
    heading: "No autonomous filing or payments",
    paragraphs: [
      "Kosh AI does not file statutory returns, submit forms, or execute payments on your behalf. Reviewing drafts, issuing approvals, and complying with applicable tax and accounting deadlines remain your responsibility.",
    ],
  },
  {
    id: "ai-outputs",
    heading: "AI-phrased explanations and draft suggestions",
    paragraphs: [
      "Ask Kosh explanations (via Groq when enabled, or local rules) and optional Tally AI suggestions are untrusted drafts checked by deterministic code. Always verify them against your original bills and ledgers.",
    ],
  },
  {
    id: "acceptable-use",
    heading: "Acceptable use and demo resets",
    paragraphs: [
      "Use Kosh AI only with records you are authorized to handle, keep your sign-in credentials confidential, and do not attempt to access another tenant's workspace or bypass security controls.",
      "Demo workspace data may be reset at any time. The workbench is provided \"as is\" and \"as available\" without warranties of uninterrupted operation or statutory completeness.",
      "Questions or account requests: [contact email to be set].",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      eyebrow="KOSH AI · TERMS OF USE"
      title="Terms"
      summary="Plain-English terms covering simulated filing, mandatory CA review, and acceptable use of Kosh AI."
      siblingHref="/privacy"
      siblingLabel="Read privacy notice"
      sections={SECTIONS}
    />
  );
}
