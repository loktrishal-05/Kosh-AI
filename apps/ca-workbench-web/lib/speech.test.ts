import test from "node:test";
import assert from "node:assert/strict";
import { bestVoice, canSynthesize, noVoiceFor, recognitionConstructor, speechLanguage, speechText, startRecognition } from "./speech.ts";

test("speech maps the workbench languages and prefers exact voices before language fallbacks", () => {
  assert.deepEqual([speechLanguage("en"), speechLanguage("hi"), speechLanguage("kn")], ["en-IN", "hi-IN", "kn-IN"]);
  const fallback = { lang: "hi" }, exact = { lang: "HI_in" }, other = { lang: "en-US" };
  assert.equal(bestVoice([fallback, other, exact], "hi"), exact);
  assert.equal(bestVoice([fallback, other], "hi"), fallback);
  assert.equal(bestVoice([fallback, other], "kn"), undefined);
  // A Windows Chrome with a Hindi but no Kannada voice must say so instead of speaking Kannada with nothing.
  assert.equal(noVoiceFor([fallback, other], "kn"), true);
  assert.equal(noVoiceFor([fallback, other], "hi"), false);
  assert.equal(noVoiceFor([], "kn"), false);
});

test("speech strips markup and emoji while keeping rupees and Indic text", () => {
  assert.equal(speechText("## **Tax** 🧾\n- [Read this](https://example.test)\n- `₹123.45` 🇮🇳 👩🏽‍💻\n> ಬಾಕಿ ತೆರಿಗೆ"), "Tax Read this ₹123.45 ಬಾಕಿ ತೆರಿಗೆ");
});

type Scope = Parameters<typeof startRecognition>[0];
type FakeRecognition = InstanceType<NonNullable<Scope["SpeechRecognition"]>>;
class Recorder implements FakeRecognition {
  static active: Recorder;
  lang = "";
  continuous = true;
  interimResults = false;
  onresult: FakeRecognition["onresult"] = null;
  onerror: FakeRecognition["onerror"] = null;
  onend: FakeRecognition["onend"] = null;
  start() { Recorder.active = this; }
  stop() { this.onend?.(); }
  abort() { this.onend?.(); }
}
const base = { speechSynthesis: undefined as unknown as SpeechSynthesis };
test("speech detection handles standard, prefixed and missing APIs", () => {
  assert.equal(recognitionConstructor({ ...base, SpeechRecognition: Recorder }), Recorder);
  assert.equal(recognitionConstructor({ ...base, webkitSpeechRecognition: Recorder }), Recorder);
  assert.equal(recognitionConstructor(base), undefined);
  assert.equal(canSynthesize(base), false);
  assert.equal(canSynthesize({ speechSynthesis: {} as SpeechSynthesis, SpeechSynthesisUtterance: class {} as typeof SpeechSynthesisUtterance }), true);
});

test("recognition shows interim text, submits only the final transcript to the input and detaches on abort", () => {
  const updates: string[] = [];
  const callbacks = { transcript: (text: string) => updates.push(text), finish: (text: string) => updates.push("final " + text), error: assert.fail };
  const handle = startRecognition({ ...base, webkitSpeechRecognition: Recorder }, "hi", callbacks);
  const recognition = Recorder.active;
  assert.equal(recognition.lang, "hi-IN");
  assert.equal(recognition.continuous, false);
  assert.equal(recognition.interimResults, true);
  recognition.onresult?.({ results: [{ isFinal: false, 0: { transcript: "कर" } }] });
  recognition.onresult?.({ results: [{ isFinal: true, 0: { transcript: "कर कितना है" } }] });
  handle?.stop();
  assert.deepEqual(updates, ["कर", "कर कितना है", "final कर कितना है"]);
  assert.equal(recognition.onresult, null);
  startRecognition({ ...base, SpeechRecognition: Recorder }, "kn", callbacks)?.abort();
  assert.equal(Recorder.active.onend, null);
});

test("recognition yields distinct unsupported, permission and no-speech feedback", () => {
  const errors: string[] = [];
  const callbacks = { transcript: assert.fail, finish: assert.fail, error: (error: string) => errors.push(error) };
  startRecognition(base, "en", callbacks);
  startRecognition({ ...base, SpeechRecognition: Recorder }, "en", callbacks);
  Recorder.active.onerror?.({ error: "not-allowed" });
  startRecognition({ ...base, SpeechRecognition: Recorder }, "en", callbacks);
  Recorder.active.onend?.();
  assert.deepEqual(errors, ["micUnsupported", "micPermission", "noSpeech"]);
});
