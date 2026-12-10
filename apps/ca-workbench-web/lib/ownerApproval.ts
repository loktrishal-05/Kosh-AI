import type { AssistantFacts } from "./assistantFacts.ts";
import type { Lang } from "./ownerText.ts";
import type { Bill } from "./tallyApi.ts";
import { paise, rupees } from "./tallyFlow.ts";

export type OwnerDecision =
  | { kind: "approved"; batchId: string; sha256: string }
  | { kind: "held"; batchId?: string; sha256?: string };

export const OWNER_APPROVAL = {
  en: {
    eyebrow: "OWNER BILL APPROVAL",
    title: "Check & approve a bill",
    subtitle: "Take a photo of a supplier bill. Check the figures in your language, then approve or ask your CA.",
    backToStatus: "← Back to GST status",
    openApprove: "Approve a bill photo",
    openApproveHint: "Snap a supplier bill, hear the GST breakdown, and approve or hold it for your CA.",
    companyLabel: "Business name",
    companyDefault: "My Business",
    takePhoto: "Take or choose bill photo",
    photoHint: "JPG, PNG or WebP photo, up to 5 MB.",
    selectedPhoto: "Selected photo:",
    pasteToggle: "Or paste words from the bill",
    billTextLabel: "Bill words",
    readBill: "Read this bill",
    reading: "Reading your bill…",
    statusReady: "Ready for your approval",
    statusWarn: "Needs your check — review warnings below",
    statusIncomplete: "Missing details — ask your CA before approving",
    statusApproved: "Approved for your books",
    statusHeld: "Sent to your CA for review",
    supplier: "Supplier",
    gstin: "Supplier GSTIN",
    invoiceNo: "Bill number",
    date: "Bill date",
    taxable: "Amount before GST",
    gst: "GST tax",
    total: "Total bill",
    notRead: "Not read",
    warningsTitle: "Checks & questions",
    approveBtn: "Approve",
    approvingBtn: "Approving…",
    askCaBtn: "Ask my CA",
    askingCaBtn: "Sending to CA…",
    approvedNote: "Approved with SHA-256 lock {hash} (Batch {batch}). Ready for Tally.",
    heldNote: "Held for your CA without approving (Batch {batch}, lock {hash}).",
    heldLocalNote: "Flagged for your CA to review. Nothing was approved or posted.",
    cannotApproveNote: "Approve is locked until the required bill details are read. Tap Ask my CA instead.",
    speechError: "Could not read this bill aloud on this device.",
    retry: "Try again",
    speechUnavailable: "Read-aloud is not available on this device.",
    safeFootnote: "Kosh AI prepares drafts only. Nothing posts to Tally or files a return without your approval.",
    invalidFile: "Choose a JPG, PNG or WebP photo up to 5 MB.",
    gstRateSuffix: "{rate}% GST",
  },
  hi: {
    eyebrow: "मालिक बिल मंज़ूरी",
    title: "बिल जाँचें और मंज़ूर करें",
    subtitle: "सप्लायर के बिल की फ़ोटो लें। अपनी भाषा में आँकड़े जाँचें, फिर मंज़ूरी दें या अपने CA से पूछें।",
    backToStatus: "← GST हाल पर वापस",
    openApprove: "बिल फ़ोटो मंज़ूर करें",
    openApproveHint: "सप्लायर बिल की फ़ोटो लें, GST विवरण सुनें और मंज़ूरी दें या CA को भेजें।",
    companyLabel: "व्यवसाय का नाम",
    companyDefault: "मेरा व्यवसाय",
    takePhoto: "बिल की फ़ोटो लें या चुनें",
    photoHint: "JPG, PNG या WebP फ़ोटो, अधिकतम 5 MB।",
    selectedPhoto: "चुनी गई फ़ोटो:",
    pasteToggle: "या बिल के शब्द यहाँ लिखें",
    billTextLabel: "बिल का पाठ",
    readBill: "यह बिल पढ़ें",
    reading: "बिल पढ़ा जा रहा है…",
    statusReady: "मंज़ूरी के लिए तैयार",
    statusWarn: "जाँच ज़रूरी — नीचे दी गई चेतावनी देखें",
    statusIncomplete: "जानकारी अधूरी — मंज़ूरी से पहले CA से पूछें",
    statusApproved: "बही के लिए मंज़ूर",
    statusHeld: "जाँच के लिए CA को भेजा गया",
    supplier: "सप्लायर",
    gstin: "सप्लायर GSTIN",
    invoiceNo: "बिल नंबर",
    date: "बिल की तारीख़",
    taxable: "GST से पहले की रकम",
    gst: "GST टैक्स",
    total: "कुल बिल",
    notRead: "पढ़ा नहीं गया",
    warningsTitle: "जाँच और सवाल",
    approveBtn: "मंज़ूर करें",
    approvingBtn: "मंज़ूरी हो रही है…",
    askCaBtn: "मेरे CA से पूछें",
    askingCaBtn: "CA को भेज रहे हैं…",
    approvedNote: "SHA-256 लॉक {hash} के साथ मंज़ूर (बैच {batch})। Tally के लिए तैयार।",
    heldNote: "बिना मंज़ूरी के CA के लिए रोका गया (बैच {batch}, लॉक {hash})।",
    heldLocalNote: "CA की जाँच के लिए चिह्नित। कुछ भी मंज़ूर या दर्ज नहीं हुआ।",
    cannotApproveNote: "ज़रूरी बिल विवरण पढ़े बिना मंज़ूरी बंद है। इसके बजाय मेरे CA से पूछें दबाएँ।",
    speechError: "इस डिवाइस पर यह बिल पढ़कर सुनाया नहीं जा सका।",
    retry: "फिर कोशिश करें",
    speechUnavailable: "इस डिवाइस पर बोलकर सुनाने की सुविधा उपलब्ध नहीं है।",
    safeFootnote: "Kosh AI केवल मसौदा तैयार करता है। आपकी मंज़ूरी के बिना न कुछ Tally में जाता है, न कोई रिटर्न फाइल होता है।",
    invalidFile: "अधिकतम 5 MB की JPG, PNG या WebP फ़ोटो चुनें।",
    gstRateSuffix: "{rate}% GST दर",
  },
  kn: {
    eyebrow: "ಮಾಲೀಕರ ಬಿಲ್ ಅನುಮೋದನೆ",
    title: "ಬಿಲ್ ಪರಿಶೀಲಿಸಿ ಅನುಮೋದಿಸಿ",
    subtitle: "ಪೂರೈಕೆದಾರರ ಬಿಲ್ ಫೋಟೋ ತೆಗೆಯಿರಿ. ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಅಂಕಿಗಳನ್ನು ನೋಡಿ, ಅನುಮೋದಿಸಿ ಅಥವಾ ನಿಮ್ಮ CA ಅವರನ್ನು ಕೇಳಿ.",
    backToStatus: "← GST ಸ್ಥಿತಿಗೆ ಹಿಂತಿರುಗಿ",
    openApprove: "ಬಿಲ್ ಫೋಟೋ ಅನುಮೋದಿಸಿ",
    openApproveHint: "ಪೂರೈಕೆದಾರರ ಬಿಲ್ ಫೋಟೋ ತೆಗೆದು, GST ವಿವರ ಕೇಳಿ, ಅನುಮೋದಿಸಿ ಅಥವಾ CA ಗೆ ಕಳುಹಿಸಿ.",
    companyLabel: "ವ್ಯಾಪಾರದ ಹೆಸರು",
    companyDefault: "ನನ್ನ ವ್ಯಾಪಾರ",
    takePhoto: "ಬಿಲ್ ಫೋಟೋ ತೆಗೆಯಿರಿ ಅಥವಾ ಆಯ್ಕೆ ಮಾಡಿ",
    photoHint: "JPG, PNG ಅಥವಾ WebP ಫೋಟೋ, ಗರಿಷ್ಠ 5 MB.",
    selectedPhoto: "ಆಯ್ಕೆ ಮಾಡಿದ ಫೋಟೋ:",
    pasteToggle: "ಅಥವಾ ಬಿಲ್ ಪದಗಳನ್ನು ಇಲ್ಲಿ ನಮೂದಿಸಿ",
    billTextLabel: "ಬಿಲ್ ಪಠ್ಯ",
    readBill: "ಈ ಬಿಲ್ ಓದಿ",
    reading: "ನಿಮ್ಮ ಬಿಲ್ ಓದುತ್ತಿದೆ…",
    statusReady: "ನಿಮ್ಮ ಅನುಮೋದನೆಗೆ ಸಿದ್ಧ",
    statusWarn: "ಪರಿಶೀಲನೆ ಅಗತ್ಯ — ಕೆಳಗಿನ ಎಚ್ಚರಿಕೆಗಳನ್ನು ನೋಡಿ",
    statusIncomplete: "ವಿವರ ಅಪೂರ್ಣ — ಅನುಮೋದಿಸುವ ಮೊದಲು CA ಅವರನ್ನು ಕೇಳಿ",
    statusApproved: "ಖಾತೆಗೆ ಅನುಮೋದಿಸಲಾಗಿದೆ",
    statusHeld: "ಪರಿಶೀಲನೆಗಾಗಿ ನಿಮ್ಮ CA ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ",
    supplier: "ಪೂರೈಕೆದಾರರು",
    gstin: "ಪೂರೈಕೆದಾರರ GSTIN",
    invoiceNo: "ಬಿಲ್ ಸಂಖ್ಯೆ",
    date: "ಬಿಲ್ ದಿನಾಂಕ",
    taxable: "GST ಸೇರಿಸುವ ಮೊದಲಿನ ಮೊತ್ತ",
    gst: "GST ತೆರಿಗೆ",
    total: "ಒಟ್ಟು ಬಿಲ್",
    notRead: "ಓದಲಾಗಲಿಲ್ಲ",
    warningsTitle: "ಪರಿಶೀಲನೆಗಳು ಮತ್ತು ಪ್ರಶ್ನೆಗಳು",
    approveBtn: "ಅನುಮೋದಿಸಿ",
    approvingBtn: "ಅನುಮೋದಿಸಲಾಗುತ್ತಿದೆ…",
    askCaBtn: "ನನ್ನ CA ಅವರನ್ನು ಕೇಳಿ",
    askingCaBtn: "CA ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
    approvedNote: "SHA-256 ಲಾಕ್ {hash} ನೊಂದಿಗೆ ಅನುಮೋದಿಸಲಾಗಿದೆ (ಬ್ಯಾಚ್ {batch}). Tally ಗೆ ಸಿದ್ಧ.",
    heldNote: "ಅನುಮೋದಿಸದೆ ನಿಮ್ಮ CA ಗಾಗಿ ತಡೆಹಿಡಿಯಲಾಗಿದೆ (ಬ್ಯಾಚ್ {batch}, ಲಾಕ್ {hash}).",
    heldLocalNote: "ನಿಮ್ಮ CA ಪರಿಶೀಲನೆಗಾಗಿ ಗುರುತಿಸಲಾಗಿದೆ. ಯಾವುದನ್ನೂ ಅನುಮೋದಿಸಿಲ್ಲ ಅಥವಾ ದಾಖಲಿಸಿಲ್ಲ.",
    cannotApproveNote: "ಅಗತ್ಯ ಬಿಲ್ ವಿವರಗಳು ಸಿಗುವವರೆಗೆ ಅನುಮೋದನೆ ಲಾಕ್ ಆಗಿದೆ. ಬದಲಿಗೆ ನನ್ನ CA ಅವರನ್ನು ಕೇಳಿ ಒತ್ತಿರಿ.",
    speechError: "ಈ ಸಾಧನದಲ್ಲಿ ಈ ಬಿಲ್ ಅನ್ನು ಓದಿ ಹೇಳಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
    retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    speechUnavailable: "ಈ ಸಾಧನದಲ್ಲಿ ಓದಿ ಹೇಳುವ ಸೌಲಭ್ಯ ಲಭ್ಯವಿಲ್ಲ.",
    safeFootnote: "Kosh AI ಕರಡುಗಳನ್ನು ಮಾತ್ರ ಸಿದ್ಧಪಡಿಸುತ್ತದೆ. ನಿಮ್ಮ ಅನುಮೋದನೆಯಿಲ್ಲದೆ Tally ಗೆ ಏನೂ ಹೋಗುವುದಿಲ್ಲ, ಯಾವುದೇ ರಿಟರ್ನ್ ಸಲ್ಲಿಕೆಯಾಗುವುದಿಲ್ಲ.",
    invalidFile: "ಗರಿಷ್ಠ 5 MB ವರೆಗಿನ JPG, PNG ಅಥವಾ WebP ಫೋಟೋ ಆಯ್ಕೆ ಮಾಡಿ.",
    gstRateSuffix: "{rate}% GST ದರ",
  },
} as const;

const FLAG_TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    TOTAL_MISMATCH: "The printed total does not match the amount before GST plus GST. Check the paper bill.",
    TOTAL_UNREADABLE: "The printed total could not be read clearly. Check it against the paper bill.",
    INVOICE_NO_MISSING: "The bill number is missing. Check the paper bill.",
    RATE_FROM_CGST_SGST: "The bill printed CGST and SGST separately, so their combined GST rate was used and matches the printed total.",
    GSTIN_INVALID: "The supplier's GSTIN checksum looks invalid. Confirm it with the supplier.",
    GSTIN_MISSING: "The supplier's GSTIN is missing. Ask the supplier before claiming credit.",
    ITC_BLOCKED_17_5: "GST on this purchase may be blocked under section 17(5). Ask your CA before claiming it.",
    GST_ASSUMED_INTRASTATE: "Assumed an intra-state supplier when splitting CGST and SGST. Confirm the supplier's state.",
    NEEDS_REVIEW: "Please verify this bill before approving.",
    SUSPICIOUS_TEXT: "Unusual instruction-like text was spotted on the bill and ignored.",
  },
  hi: {
    TOTAL_MISMATCH: "प्रिंट किया गया कुल, GST से पहले की रकम और GST के जोड़ से मेल नहीं खाता। कागज़ का बिल जाँचें।",
    TOTAL_UNREADABLE: "प्रिंट किया गया कुल साफ़ पढ़ा नहीं जा सका। कागज़ के बिल से मिलाएँ।",
    INVOICE_NO_MISSING: "बिल नंबर गायब है। कागज़ के बिल पर देखें।",
    RATE_FROM_CGST_SGST: "बिल में CGST और SGST अलग छपे हैं, इसलिए कुल GST दर ली गई और वह प्रिंट कुल से मेल खाती है।",
    GSTIN_INVALID: "सप्लायर का GSTIN गलत लगता है। सप्लायर से पुष्टि करें।",
    GSTIN_MISSING: "सप्लायर का GSTIN नहीं है। इनपुट क्रेडिट लेने से पहले सप्लायर से पूछें।",
    ITC_BLOCKED_17_5: "इस ख़रीद पर धारा 17(5) के तहत इनपुट क्रेडिट रोका जा सकता है। अपने CA से पूछें।",
    GST_ASSUMED_INTRASTATE: "CGST और SGST बाँटने के लिए सप्लायर को अपने ही राज्य का माना गया है। राज्य जाँचें।",
    NEEDS_REVIEW: "मंज़ूरी से पहले कृपया इस बिल की जाँच करें।",
    SUSPICIOUS_TEXT: "बिल पर असामान्य निर्देश जैसा पाठ मिला जिसे अनदेखा किया गया।",
  },
  kn: {
    TOTAL_MISMATCH: "ಮುದ್ರಿತ ಒಟ್ಟು ಮೊತ್ತವು GST ಸೇರಿಸುವ ಮೊದಲಿನ ಮೊತ್ತ + GST ಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ. ಕಾಗದದ ಬಿಲ್ ಪರಿಶೀಲಿಸಿ.",
    TOTAL_UNREADABLE: "ಮುದ್ರಿತ ಒಟ್ಟು ಮೊತ್ತವನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಓದಲಾಗಲಿಲ್ಲ. ಕಾಗದದ ಬಿಲ್‌ನೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ.",
    INVOICE_NO_MISSING: "ಬಿಲ್ ಸಂಖ್ಯೆ ಕಾಣಿಸುತ್ತಿಲ್ಲ. ಕಾಗದದ ಬಿಲ್‌ನಲ್ಲಿ ನೋಡಿ.",
    RATE_FROM_CGST_SGST: "ಬಿಲ್‌ನಲ್ಲಿ CGST ಮತ್ತು SGST ಪ್ರತ್ಯೇಕವಾಗಿರುವುದರಿಂದ ಒಟ್ಟು GST ದರವನ್ನು ಬಳಸಲಾಗಿದೆ ಮತ್ತು ಅದು ಮುದ್ರಿತ ಮೊತ್ತಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ.",
    GSTIN_INVALID: "ಪೂರೈಕೆದಾರರ GSTIN ತಪ್ಪಾಗಿರಬಹುದು. ಪೂರೈಕೆದಾರರೊಂದಿಗೆ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
    GSTIN_MISSING: "ಪೂರೈಕೆದಾರರ GSTIN ಇಲ್ಲ. ಕ್ರೆಡಿಟ್ ಪಡೆಯುವ ಮೊದಲು ಪೂರೈಕೆದಾರರನ್ನು ಕೇಳಿ.",
    ITC_BLOCKED_17_5: "ಸೆಕ್ಷನ್ 17(5) ಅಡಿಯಲ್ಲಿ ಈ ಖರೀದಿಯ GST ಕ್ರೆಡಿಟ್ ತಡೆಯಲ್ಪಡಬಹುದು. ನಿಮ್ಮ CA ಅವರನ್ನು ಕೇಳಿ.",
    GST_ASSUMED_INTRASTATE: "CGST ಮತ್ತು SGST ವಿಭಜಿಸಲು ಪೂರೈಕೆದಾರರು ನಿಮ್ಮ ರಾಜ್ಯದವರೇ ಎಂದು ಭಾವಿಸಲಾಗಿದೆ. ರಾಜ್ಯವನ್ನು ಪರಿಶೀಲಿಸಿ.",
    NEEDS_REVIEW: "ಅನುಮೋದಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ಈ ಬಿಲ್ ಪರಿಶೀಲಿಸಿ.",
    SUSPICIOUS_TEXT: "ಬಿಲ್‌ನಲ್ಲಿ ಅಸಾಮಾನ್ಯ ಸೂಚನೆ ಪಠ್ಯ ಕಂಡುಬಂದಿದ್ದು ಅದನ್ನು ನಿರ್ಲಕ್ಷಿಸಲಾಗಿದೆ.",
  },
};

const NEW_LEDGER_TEXT: Record<Lang, (name: string) => string> = {
  en: name => `New supplier ledger "${name}" will be created in Tally when approved.`,
  hi: name => `मंज़ूरी पर Tally में नया सप्लायर खाता "${name}" बनाया जाएगा।`,
  kn: name => `ಅನುಮೋದಿಸಿದಾಗ Tally ಯಲ್ಲಿ ಹೊಸ ಪೂರೈಕೆದಾರರ ಖಾತೆ "${name}" ರಚಿಸಲಾಗುತ್ತದೆ.`,
};

export function ownerFlagText(flag: string, lang: Lang): string {
  if (flag.startsWith("NEW_LEDGER:")) return NEW_LEDGER_TEXT[lang](flag.slice("NEW_LEDGER:".length));
  if (flag.startsWith("AI_SUGGESTED:")) return FLAG_TRANSLATIONS[lang].NEEDS_REVIEW;
  return FLAG_TRANSLATIONS[lang][flag] ?? flag;
}

function tryRupees(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").replace(/,/g, "").trim();
  return /^\d+(?:\.\d{1,2})?$/.test(cleaned) ? rupees(paise(cleaned)) : "";
}

export interface BillSummary {
  supplier: string;
  gstin: string;
  invoiceNo: string;
  date: string;
  taxable: string;
  gst: string;
  total: string;
  rate: string;
  warnings: string[];
  hasBlockingRisk: boolean;
}

export function extractBillSummary(bill: Bill, lang: Lang): BillSummary {
  const t = OWNER_APPROVAL[lang];
  const ex = bill.extracted;
  const taxable = tryRupees(ex.taxable) || (ex.taxable ?? "").trim() || t.notRead;
  const rate = (ex.rate ?? "").replace(/%/g, "").trim();

  let gstPaise = 0n;
  let hasGstLine = false;
  let draftTotalPaise = 0n;
  if (bill.draft) {
    for (const line of bill.draft.lines) {
      const amt = paise(line.amount);
      if (line.side === "Dr") draftTotalPaise += amt;
      if (line.ledger.startsWith("Input ")) {
        gstPaise += amt;
        hasGstLine = true;
      }
    }
  }
  const gst = hasGstLine
    ? `${rupees(gstPaise)}${rate ? ` (${t.gstRateSuffix.replace("{rate}", rate)})` : ""}`
    : rate
      ? t.gstRateSuffix.replace("{rate}", rate)
      : t.notRead;
  const total = tryRupees(ex.total_amount) || (bill.draft ? rupees(draftTotalPaise) : (ex.total_amount ?? "").trim() || t.notRead);

  const warnings = [...bill.questions, ...bill.flags.map(flag => ownerFlagText(flag, lang))];
  const hasBlockingRisk = !bill.draft || bill.flags.some(f => ["TOTAL_MISMATCH", "TOTAL_UNREADABLE", "GSTIN_INVALID", "GSTIN_MISSING"].includes(f));

  return {
    supplier: (ex.supplier_name ?? "").trim() || bill.draft?.party || t.notRead,
    gstin: (ex.supplier_gstin ?? "").trim() || bill.draft?.party_gstin || t.notRead,
    invoiceNo: (ex.invoice_no ?? "").trim() || bill.draft?.number || t.notRead,
    date: (ex.invoice_date ?? "").trim() || bill.draft?.date || t.notRead,
    taxable,
    gst,
    total,
    rate,
    warnings,
    hasBlockingRisk,
  };
}

export function ownerBillSpeech(bill: Bill, lang: Lang): string {
  const t = OWNER_APPROVAL[lang];
  const s = extractBillSummary(bill, lang);
  const parts = [
    `${t.supplier}: ${s.supplier}.`,
    `${t.invoiceNo}: ${s.invoiceNo}.`,
    `${t.date}: ${s.date}.`,
    `${t.taxable}: ${s.taxable}.`,
    `${t.gst}: ${s.gst}.`,
    `${t.total}: ${s.total}.`,
  ];
  if (s.warnings.length) parts.push(`${t.warningsTitle}: ${s.warnings.join(" ")}`);
  parts.push(bill.draft ? `${t.approveBtn} / ${t.askCaBtn}.` : `${t.askCaBtn}.`);
  return parts.join(" ");
}

export function ownerBillFacts(bill: Bill | null, lang: Lang): AssistantFacts | null {
  if (!bill) return null;
  const t = OWNER_APPROVAL[lang];
  const s = extractBillSummary(bill, lang);
  return {
    topic: t.title,
    items: [
      { key: "supplier", label: t.supplier, value: s.supplier, unit: "text" },
      { key: "invoice_no", label: t.invoiceNo, value: s.invoiceNo, unit: "text" },
      { key: "bill_date", label: t.date, value: s.date, unit: "date" },
      { key: "taxable_value", label: t.taxable, value: s.taxable, unit: "text" },
      { key: "gst_tax", label: t.gst, value: s.gst, unit: "text" },
      { key: "total_bill", label: t.total, value: s.total, unit: "text" },
      { key: "warning_count", label: t.warningsTitle, value: s.warnings.length, unit: "count" },
    ],
  };
}
