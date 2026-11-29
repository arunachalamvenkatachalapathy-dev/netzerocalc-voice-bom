import React, { useState } from 'react';
import { Mic, PlusCircle } from 'lucide-react';
import { parseBomText, toBomItems } from '../services/ghg/voiceBom.mjs';
import { DEFAULT_EMISSION_FACTORS } from '../services/ghg/factorRegistry.js';
import { mergeBomItems } from '../services/ghg/bomMerge.js';

// Voice summary box: speak or type the day's materials, the local keyless parser
// turns the words into BOM rows with quantities and matched factors, and the rows
// land directly in the BOM below. No AI API calls - parsing is fully on-device.
export default function VoiceBomPanel({ currentBOM, setCurrentBOM, showToast, autoFocus = false }) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState('en-IN');
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  const listen = () => {
    if (!SR) { showToast && showToast('This browser has no speech recognition. Type the summary instead.'); return; }
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => setText((prev) => (prev ? prev + ', ' : '') + e.results[0][0].transcript);
    rec.onerror = () => showToast && showToast('Could not hear you. Tap the mic and try again.');
    rec.onend = () => setListening(false);
    rec.start();
  };

  const addToBom = (rawText) => {
    const source = rawText !== undefined ? rawText : text;
    const rows = parseBomText(source);
    if (!rows.length) { showToast && showToast('Say or type something like: 25 kg aluminium sheet, 300 units grid electricity.'); return; }
    const items = toBomItems(rows, DEFAULT_EMISSION_FACTORS);
    setCurrentBOM(mergeBomItems(currentBOM, items));
    const matched = items.filter((i) => i.factorId).length;
    showToast && showToast(`Added ${items.length} item(s) from the summary box. ${matched} matched to a published factor; approve rows below after checking.`);
    setText('');
  };

  const boxRef = React.useRef(null);
  React.useEffect(() => {
    if (autoFocus && boxRef.current) {
      boxRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      boxRef.current.focus();
    }
  }, [autoFocus]);

  return (
    <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-sm p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">Wispr voice - summary box</h2>
          <p className="text-xs text-slate-500">Dictate into the box with Wispr Flow (any language), tap the mic for the browser's built-in speech engine, or type. The on-device parser turns the words into English BOM rows with matched emission factors, and shows the words it heard next to each row for checking. Parsing is local only - no external AI service, no keys, nothing uploaded. Examples: "25 kg aluminium sheet, 500 litres diesel" - "nooru naapathu units grid electricity" - "तीन सौ यूनिट बिजली".</p>
        </div>
        <select aria-label="Recognition language" value={lang} onChange={(e) => setLang(e.target.value)} className="border border-slate-300 rounded-lg px-2 py-1 text-sm">
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">Hindi</option>
          <option value="ta-IN">Tamil</option>
        </select>
      </div>
      <textarea
        ref={boxRef}
        aria-label="Summary box"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="Dictate with Wispr Flow, tap the mic, or type: 25 kg aluminium sheet, 300 units grid electricity, 500 litres diesel"
        className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-emerald-500 outline-none"
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={listen} className={`flex items-center gap-2 rounded-xl px-4 py-2 font-bold text-white ${listening ? 'bg-rose-600' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
          <Mic className="w-4 h-4" /> {listening ? 'Listening...' : 'Tap and speak'}
        </button>
        <button type="button" onClick={() => addToBom()} className="flex items-center gap-2 rounded-xl px-4 py-2 font-bold bg-slate-900 text-white hover:bg-slate-700">
          <PlusCircle className="w-4 h-4" /> Add to BOM
        </button>
      </div>
    </div>
  );
}
