import { LANGS, type Lang } from "./ownerText.ts";

type RecognitionEvent = { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Pick<Window, "speechSynthesis"> & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
  SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance;
};

export const speechLanguage = (lang: Lang) => LANGS.find(choice => choice.code === lang)!.speech;
export function recognitionConstructor(scope: SpeechWindow) {
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}
export function canSynthesize(scope: SpeechWindow) {
  return !!scope.speechSynthesis && typeof scope.SpeechSynthesisUtterance === "function";
}
export function bestVoice<T extends { lang: string }>(voices: readonly T[], lang: Lang): T | undefined {
  const tag = (voice: T) => voice.lang.toLowerCase().replace(/_/g, "-");
  const exact = speechLanguage(lang).toLowerCase();
  return voices.find(voice => tag(voice) === exact) ?? voices.find(voice => tag(voice).split("-")[0] === lang);
}
/** True only when the device lists voices and none speaks this language; an empty list may still be loading. */
export function noVoiceFor<T extends { lang: string }>(voices: readonly T[], lang: Lang) {
  return voices.length > 0 && !bestVoice(voices, lang);
}
export function speechText(text: string) {
  return text
    .replace(/!?(?:\[([^\]]+)\])\([^\n)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-+*]|\d+\.)\s+/gm, "")
    .replace(/\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/gu, "")
    .replace(/\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/gu, "")
    .replace(/[*_`~]|^\s*[-=]{3,}\s*$/gm, "")
    .replace(/\s+/g, " ").trim();
}

export function speechUtterance(text: string, lang: string) {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  return utterance;
}

export function recognitionError(error: string) {
  if (error === "not-allowed" || error === "service-not-allowed" || error === "PermissionDeniedError" || error === "NotAllowedError" || error === "SecurityError") return "micPermission";
  if (error === "no-speech") return "noSpeech";
  if (error === "language-not-supported" || error === "NotSupportedError") return "micUnsupported";
  return "micFailed";
}

export function startRecognition(scope: SpeechWindow, lang: Lang, callbacks: {
  transcript: (text: string) => void;
  finish: (text: string) => void;
  error: (key: ReturnType<typeof recognitionError>) => void;
}) {
  const Create = recognitionConstructor(scope);
  if (!Create) { callbacks.error("micUnsupported"); return; }
  try {
    const recognition = new Create();
    let final = "";
    recognition.lang = speechLanguage(lang);
    recognition.continuous = false;
    recognition.interimResults = true;
    const detach = () => { recognition.onresult = null; recognition.onerror = null; recognition.onend = null; };
    recognition.onresult = ({ results }) => {
      const recognized = Array.from(results);
      final = recognized.filter(result => result.isFinal).map(result => result[0].transcript).join(" ").trim();
      callbacks.transcript(recognized.map(result => result[0].transcript).join(" ").trim());
    };
    recognition.onerror = ({ error }) => { detach(); callbacks.error(recognitionError(error)); };
    recognition.onend = () => { detach(); if (final) callbacks.finish(final); else callbacks.error("noSpeech"); };
    recognition.start();
    return { stop: () => recognition.stop(), abort: () => { detach(); recognition.abort(); } };
  } catch (error) {
    callbacks.error(recognitionError(error instanceof Error ? error.name : ""));
  }
}
