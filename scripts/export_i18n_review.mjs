import { fileURLToPath } from "node:url";
import { AUTH } from "../apps/ca-workbench-web/lib/authText.ts";
import { LAND, LAND_LANGS } from "../apps/ca-workbench-web/lib/landingText.ts";
import { OWNER, LANGS, LISTEN } from "../apps/ca-workbench-web/lib/ownerText.ts";
import { OWNER_APPROVAL } from "../apps/ca-workbench-web/lib/ownerApproval.ts";
import { WORKBENCH } from "../apps/ca-workbench-web/lib/workbenchText.ts";
import { ASSISTANT } from "../apps/ca-workbench-web/lib/assistantText.ts";
import { AUDIT_TEXT } from "../apps/ca-workbench-web/lib/auditText.ts";
import { COMPLIANCE } from "../apps/ca-workbench-web/lib/complianceText.ts";
import { VENDOR_TEXT } from "../apps/ca-workbench-web/lib/vendorText.ts";
import { SUPPLIER_REMINDER } from "../apps/ca-workbench-web/lib/supplierReminderText.ts";
import { NOTICE_TEXT } from "../apps/ca-workbench-web/lib/noticeText.ts";
import { CASH } from "../apps/ca-workbench-web/lib/cashText.ts";
import { IMPORT_TEXT } from "../apps/ca-workbench-web/lib/importText.ts";
import { WORKSPACE_TEXT } from "../apps/ca-workbench-web/lib/workspaceText.ts";

const languages = ["en", "hi", "kn"];
const labels = (choices, lang) => choices.find(({ code }) => code === lang)?.label;
const withExtras = (catalog, extras) =>
  Object.fromEntries(languages.map(lang => [lang, { ...catalog[lang], ...extras(lang) }]));

const catalogs = {
  "ownerText.ts": withExtras(OWNER, lang => ({ LANGS: { label: labels(LANGS, lang) }, LISTEN: LISTEN[lang] })),
  "ownerApproval.ts": OWNER_APPROVAL,
  "landingText.ts": withExtras(LAND, lang => ({ LAND_LANGS: { label: labels(LAND_LANGS, lang) } })),
  "authText.ts": AUTH,
  "workbenchText.ts": WORKBENCH,
  "assistantText.ts": ASSISTANT,
  "complianceText.ts": COMPLIANCE,
  "vendorText.ts": VENDOR_TEXT,
  "supplierReminderText.ts": SUPPLIER_REMINDER,
  "noticeText.ts": NOTICE_TEXT,
  "cashText.ts": CASH,
  "importText.ts": IMPORT_TEXT,
  "workspaceText.ts": WORKSPACE_TEXT,
  "auditText.ts": AUDIT_TEXT,
};

// Owner formatters interpolate their arguments directly. Pass named markers to show the templates.
const ownerMarkers = {
  due: ["{n}", "{d}"],
  late: ["{n}", "{d}"],
  missing: ["{n}"],
  mismatch: ["{n}"],
  cash: ["{p}"],
  pay: ["{a}"],
};

function flatten(value, key = "") {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([part, child]) => flatten(child, key ? `${key}.${part}` : part));
  }
  if (typeof value === "function") {
    const markers = ownerMarkers[key];
    if (!markers || markers.length < value.length) {
      throw new Error(`Declare review markers for formatter ${key}`);
    }
    value = value(...markers);
  }
  return [[key, value]];
}

export const reviewTables = Object.entries(catalogs).map(([file, catalog]) => {
  const translations = languages.map(lang => new Map(flatten(catalog[lang])));
  const keys = new Set(translations.flatMap(entries => [...entries.keys()]));
  return {
    file,
    rows: [...keys].map(key => {
      const [en, hi, kn] = translations.map(entries => entries.get(key));
      return { key, en, hi, kn };
    }),
  };
});

const placeholders = value => (value.match(/\{[\w]+\}/g) ?? []).sort().join(", ");
const expectedScripts = { hi: /[\p{Script=Devanagari}&&\p{Letter}]/v, kn: /[\p{Script=Kannada}&&\p{Letter}]/v };
const productName = /^(?:Kosh AI|TaxSetu|Tally|TallyPrime)$/i;
const numberOrUnit = /^(?:[+−-]?₹?\s*\p{Nd}+(?:[.,]\p{Nd}+)*\s*)?(?:%|×|₹|B|kB|KB|MB|GB|TB|ms|s|min|h|kg|g|km|m|cm|mm|INR)?$/u;

export function mechanicalIssues(tables = reviewTables) {
  const issues = [];
  for (const { file, rows } of tables) {
    for (const row of rows) {
      for (const lang of languages) {
        const value = row[lang];
        const location = `${file} / ${row.key} / ${lang}`;
        if (typeof value !== "string" || !value.trim()) {
          issues.push(`${location} has no non-empty text.`);
          continue;
        }
        if (lang === "en") continue;
        if (typeof row.en === "string" && placeholders(value) !== placeholders(row.en)) {
          issues.push(`${location} has placeholder(s) ${placeholders(value) || "(none)"}, expected ${placeholders(row.en) || "(none)"}.`);
        }
        const text = value.trim();
        if (!expectedScripts[lang].test(text) && !productName.test(text) && !numberOrUnit.test(text)) {
          issues.push(`${location} contains no ${lang === "hi" ? "Devanagari" : "Kannada"} letters.`);
        }
      }
    }
  }
  return issues;
}

function cell(value) {
  if (typeof value !== "string") return "";
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/[\\`*_\[\]|]/g, "\\$&").replace(/\r?\n/g, "<br>");
}

function renderPacket() {
  const issues = mechanicalIssues();
  return [
    "# Hindi and Kannada native-speaker review",
    "",
    "Review your native language as a speaker familiar with the way Indian shopkeepers talk about bills, books and tax.",
    "",
    "- Check whether GST, ITC (input tax credit), invoice, ledger and tax deadline are accurate and used consistently.",
    "- Use a polite, natural register that a shopkeeper can understand. Check spelling, punctuation and the correct script. Product names and familiar acronyms may stay in Latin script.",
    "- Compare with English for changes in meaning, missing instructions and who is responsible for each action. Keep placeholders such as `{n}` and `{d}` intact. Dotted numbers in keys are zero-based list positions.",
    "",
    "Edit the last two columns and send back the edited file. Mark **OK** or **change** for the language you reviewed, for example **Hindi: OK**. For a change, put the full replacement in **Suggested wording** and label it Hindi or Kannada. If you review both languages, record a verdict for each.",
    "",
    "## Reviewer sign-off",
    "",
    "| Language | Reviewer | Date |",
    "| --- | --- | --- |",
    "| Hindi | Machine back-translation (Google Translate), approved by the team lead. Native speaker: pending for the final | 10 Dec 2026 |",
    "| Kannada | Machine back-translation (Google Translate), approved by the team lead. Native speaker: pending for the final | 10 Dec 2026 |",
    "",
    "Back-translation check (10 Dec 2026): all 55 owner-screen rows (`ownerText`, `ownerApproval`) in each language were translated back to English with Google Translate and every one kept the English meaning, including the safety footnote and the overdue line. This checks meaning, not how natural the wording sounds; other screens were checked only by the AI-assisted read below.",
    "",
    "## Mechanical issues found",
    "",
    ...(issues.length ? issues.map(issue => `- ${issue}`) : ["None. All entries passed the non-empty text, placeholder and script checks."]),
    "",
    "## Corrections made before native review",
    "",
    "On 10 December 2026 an AI-assisted read of every row corrected these meaning errors. It is not a native-speaker sign-off; please check the corrected rows too.",
    "",
    "- `landingText` steps.7 (Kannada, Hindi): the step read as an instruction to the user (\"save, do not file\"); it now says Kosh AI saves and never files.",
    "- `assistantText` net\\_gst\\_payable (Hindi): \"कुल\" (total) replaced by \"शुद्ध\" (net).",
    "- `importText` taxable, mapHelp, issue\\_amount (Kannada): \"ತೆರಿಗೆ ಮೌಲ್ಯ\" (tax value) replaced by \"ತೆರಿಗೆಗೆ ಒಳಪಡುವ ಮೌಲ್ಯ\" (taxable value). home (Hindi): \"किताबें\" (books to read) replaced by \"बही\".",
    "- `cashText` net (Kannada): \"ನಿವ್ವಳ ಆದಾಯ\" (net income) replaced by the net cash received.",
    "- `ownerApproval` safeFootnote (Hindi, Kannada): restored the missing \"or files a return\". taxable, TOTAL\\_MISMATCH, heldNote, askCaBtn, cannotApproveNote (Kannada): grammar and \"held\" instead of \"reserved\".",
    "- `workbenchText` statements, myBooks, noticeBooks (Kannada; statements also Hindi): financial statements and account books instead of spoken statements and reading books.",
    "- `noticeText` privacy (Kannada): the sentence said the notice does not upload itself; it now says the notice is not uploaded or saved.",
    "- `ownerText` late (new row, all languages): a past due date used to read \"due in 0 days\"; it now says how many days ago it was due. Please review this new wording.",
    "",
    ...reviewTables.flatMap(({ file, rows }) => [
      `## \`${file}\``,
      "",
      "| key | English | Hindi | Kannada | Reviewer verdict (OK / change) | Suggested wording |",
      "| --- | --- | --- | --- | --- | --- |",
      ...rows.map(({ key, en, hi, kn }) => `| ${[key, en, hi, kn].map(cell).join(" | ")} | | |`),
      "",
    ]),
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(renderPacket());
}
