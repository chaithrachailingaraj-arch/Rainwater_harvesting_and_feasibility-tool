import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, PhoneOff, Send, Volume2, VolumeX, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface TranscriptEntry {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

// Extend window type for Web Speech API speech recognition
declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

export function LiveVoiceAssistant() {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [error, setError] = useState('');
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const recognitionRef = useRef<any>(null);
  const entryIdRef = useRef(1);

  const speakText = (text: string) => {
    if (voiceMuted || typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const langMap: Record<string, string> = {
      en: 'en-US',
      kn: 'kn-IN',
      hi: 'hi-IN',
    };
    utterance.lang = langMap[language] || 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const sendToAssistant = async (userPrompt: string) => {
    const trimmed = userPrompt.trim();
    if (!trimmed) return;

    setTranscripts((prev) => [...prev.slice(-14), { id: entryIdRef.current++, role: 'user', text: trimmed }]);
    setError('');

    try {
      const resp = await fetch('/api/voice-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, language }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to get assistant response.');
      }
      const reply = String(data.reply || '').trim();
      if (reply) {
        setTranscripts((prev) => [
          ...prev.slice(-14),
          { id: entryIdRef.current++, role: 'assistant', text: reply },
        ]);
        speakText(reply);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to assistant API.';
      setError(msg);
    }
  };

  const startListening = () => {
    setError('');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Speech recognition is not supported in this browser. You can type your questions below.');
      return;
    }

    try {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }

      const recognition = new SpeechRec();
      recognitionRef.current = recognition;
      const langMap: Record<string, string> = {
        en: 'en-US',
        kn: 'kn-IN',
        hi: 'hi-IN',
      };
      recognition.lang = langMap[language] || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          sendToAssistant(transcript);
        }
      };
      recognition.onerror = (e: any) => {
        setListening(false);
        if (e.error !== 'no-speech' && e.error !== 'aborted') {
          setError(`Speech recognition note: ${e.error}`);
        }
      };
      recognition.onend = () => setListening(false);

      recognition.start();
    } catch (err) {
      setListening(false);
      setError(err instanceof Error ? err.message : 'Unable to start speech recognition.');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
  };

  const handleStartSession = () => {
    setActive(true);
    stopSpeaking();
    const greetingMap: Record<string, string> = {
      en: 'Hello! I am your Rainwise assistant. Ask me anything about rooftop rainwater catchment, tank sizing, or system maintenance.',
      kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ Rainwise ಸಹಾಯಕ. ಛಾವಣಿ ಮಳೆನೀರು ಸಂಗ್ರಹಣೆ, ಟ್ಯಾಂಕ್ ಗಾತ್ರ ಅಥವಾ ನಿರ್ವಹಣೆ ಕುರಿತು ಕೇಳಿ.',
      hi: 'नमस्ते! मैं आपका Rainwise सहायक हूँ। छत वर्षा जल संचयन, टैंक आकार या रखरखाव के बारे में मुझसे पूछें।',
    };
    const greeting = greetingMap[language] || greetingMap.en;
    setTranscripts([{ id: entryIdRef.current++, role: 'assistant', text: greeting }]);
    speakText(greeting);
  };

  const handleEndSession = () => {
    stopListening();
    stopSpeaking();
    setActive(false);
    setTranscripts([]);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    setTextInput('');
    sendToAssistant(trimmed);
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-[#0E1730] px-4 py-2.5 text-xs font-semibold text-cyan-200 shadow-lg shadow-black/40 transition-colors hover:border-cyan-300 hover:bg-[#142042]"
        >
          <AudioLines className="h-4 w-4 text-cyan-300" />
          <span>{t.voice.openButton}</span>
        </button>
      ) : (
        <section
          aria-label={t.voice.title}
          className="w-[340px] sm:w-[380px] rounded-xl border border-slate-700/90 bg-[#0E1730] shadow-2xl shadow-black/60 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#091124] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <AudioLines className="h-4 w-4 text-cyan-300 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-slate-50 truncate">
                  {t.voice.title}
                </h2>
              </div>
              <p className="text-[11px] text-slate-400 truncate">{t.voice.subtitle}</p>
            </div>
            <button
              type="button"
              aria-label={t.voice.close}
              onClick={() => {
                handleEndSession();
                setOpen(false);
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3">
            {!active ? (
              <div className="py-6 text-center space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed px-2">
                  {t.voice.idle}
                </p>
                <button
                  type="button"
                  onClick={handleStartSession}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
                >
                  <AudioLines className="h-4 w-4" />
                  {t.voice.startBtn}
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={
                      listening
                        ? 'text-cyan-300 font-medium animate-pulse'
                        : speaking
                          ? 'text-violet-300 font-medium'
                          : 'text-slate-400'
                    }
                  >
                    {listening ? t.voice.listening : speaking ? 'Speaking...' : 'Ready — tap mic to speak'}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setVoiceMuted((v) => !v);
                      if (!voiceMuted) stopSpeaking();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    {voiceMuted ? <VolumeX className="h-3.5 w-3.5 text-amber-300" /> : <Volume2 className="h-3.5 w-3.5 text-cyan-300" />}
                    {voiceMuted ? 'Voice Muted' : 'Voice Active'}
                  </button>
                </div>

                {transcripts.length > 0 && (
                  <div className="max-h-48 overflow-y-auto space-y-2 rounded-lg border border-slate-800 bg-[#070D1F] p-3 text-xs">
                    {transcripts.map((entry) => (
                      <div key={entry.id} className="space-y-0.5">
                        <span
                          className={`font-semibold ${
                            entry.role === 'user' ? 'text-violet-300' : 'text-cyan-300'
                          }`}
                        >
                          {entry.role === 'user' ? t.voice.youLabel : t.voice.assistantLabel}:
                        </span>{' '}
                        <span className="text-slate-200 leading-relaxed">{entry.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                {error && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={listening ? stopListening : startListening}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${
                      listening
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    }`}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {listening ? 'Stop Listening' : 'Tap to Speak'}
                  </button>
                  <button
                    type="button"
                    onClick={handleEndSession}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3.5 py-2.5 text-xs font-semibold text-rose-300 hover:border-rose-500/60 hover:bg-rose-950/30"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    {t.voice.stopBtn}
                  </button>
                </div>

                <form onSubmit={handleSendText} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t.voice.textPlaceholder}
                    className="flex-1 rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    aria-label={t.voice.sendText}
                    className="inline-flex items-center justify-center rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
