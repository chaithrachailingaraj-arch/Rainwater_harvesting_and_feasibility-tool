import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, PhoneOff, Send, Volume2, VolumeX, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { SupportedLanguage } from '../lib/i18n';

interface TranscriptEntry {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

const GREETING_MAP: Record<string, string> = {
  en: 'Hello! I am your Rainwise assistant. Ask me anything about rooftop rainwater harvesting, roof sizing, tanks, or maintenance.',
  kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ Rainwise ಸಹಾಯಕ. ಛಾವಣಿ ಮಳೆನೀರು ಕೊಯ್ಲು, ಟ್ಯಾಂಕ್ ಗಾತ್ರ ಅಥವಾ ನಿರ್ವಹಣೆಯ ಕುರಿತು ಏನನ್ನಾದರೂ ಕೇಳಿ.',
  hi: 'नमस्ते! मैं आपका Rainwise सहायक हूँ। छत वर्षा जल संचयन, टैंक के आकार या रखरखाव के बारे में मुझसे कुछ भी पूछें।',
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function LiveVoiceAssistant() {
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [error, setError] = useState('');
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const silenceMonitorRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const entryIdRef = useRef(1);
  const speakSeqRef = useRef(0);
  const languageRef = useRef(language);
  const voiceMutedRef = useRef(voiceMuted);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    transcriptsRef.current = transcripts;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, thinking, transcribing]);

  useEffect(() => {
    if (!active) return;
    setTranscripts((prev) => {
      if (prev.length === 1 && prev[0].role === 'assistant') {
        return [{ ...prev[0], text: GREETING_MAP[language] || GREETING_MAP.en }];
      }
      return prev;
    });
  }, [language, active]);

  const stopSpeaking = () => {
    speakSeqRef.current += 1;
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
      } catch {
        // Ignore
      }
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const fallbackBrowserSpeak = (text: string, langCode: string, seqId: number) => {
    if (voiceMutedRef.current || typeof window === 'undefined' || !window.speechSynthesis) {
      setSpeaking(false);
      return;
    }
    if (speakSeqRef.current !== seqId) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const langMap: Record<string, string> = {
      en: 'en-US',
      kn: 'kn-IN',
      hi: 'hi-IN',
    };
    const targetLocale = langMap[langCode] || 'en-US';
    utterance.lang = targetLocale;

    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langCode.toLowerCase()));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onstart = () => {
      if (speakSeqRef.current === seqId) setSpeaking(true);
    };
    utterance.onend = () => {
      if (speakSeqRef.current === seqId) setSpeaking(false);
    };
    utterance.onerror = () => {
      if (speakSeqRef.current === seqId) setSpeaking(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  const speakText = async (text: string, langCode = languageRef.current) => {
    stopSpeaking();
    if (voiceMutedRef.current || !text.trim()) return;

    const seqId = ++speakSeqRef.current;
    setSpeaking(true);

    try {
      const resp = await fetch('/api/voice-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: langCode }),
        signal: AbortSignal.timeout(8000),
      });

      if (speakSeqRef.current !== seqId || voiceMutedRef.current) {
        setSpeaking(false);
        return;
      }

      if (resp.ok) {
        const raw = await resp.text();
        let data: { audioBase64?: string; mimeType?: string } = {};
        try {
          data = JSON.parse(raw) as typeof data;
        } catch {
          data = {};
        }
        if (data.audioBase64) {
          const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audioPlayerRef.current = audio;
          audio.onended = () => {
            if (speakSeqRef.current === seqId) {
              setSpeaking(false);
              audioPlayerRef.current = null;
            }
          };
          audio.onerror = () => {
            if (speakSeqRef.current === seqId) {
              audioPlayerRef.current = null;
              fallbackBrowserSpeak(text, langCode, seqId);
            }
          };
          await audio.play();
          return;
        }
      }
    } catch {
      // Fall back to browser speech synthesis below
    }

    fallbackBrowserSpeak(text, langCode, seqId);
  };

  const cleanupMediaRecorder = () => {
    if (recordTimerRef.current !== null) {
      window.clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (silenceMonitorRef.current !== null) {
      window.clearInterval(silenceMonitorRef.current);
      silenceMonitorRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        void audioContextRef.current.close();
      } catch {
        // Ignore
      }
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
      cleanupMediaRecorder();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendToAssistant = async (userPrompt: string) => {
    const trimmed = userPrompt.trim();
    if (!trimmed) return;

    const activeLang = languageRef.current;
    const priorHistory = transcriptsRef.current.slice(-12).map((item) => ({
      role: item.role,
      text: item.text,
    }));

    setTranscripts((prev) => [
      ...prev.slice(-18),
      { id: entryIdRef.current++, role: 'user', text: trimmed },
    ]);
    setError('');
    setThinking(true);

    try {
      const resp = await fetch('/api/voice-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          language: activeLang,
          history: priorHistory,
        }),
      });
      const raw = await resp.text();
      let data: { reply?: string; replyLanguage?: string; error?: string } = {};
      try {
        data = JSON.parse(raw) as typeof data;
      } catch {
        throw new Error('Assistant server busy. Please retry.');
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to get assistant response.');
      }
      const typed = data;
      const reply = String(typed.reply || '').trim();
      const replyLang: SupportedLanguage =
        typed.replyLanguage === 'kn' || typed.replyLanguage === 'hi' || typed.replyLanguage === 'en'
          ? typed.replyLanguage
          : activeLang;
      if (reply) {
        setTranscripts((prev) => [
          ...prev.slice(-18),
          { id: entryIdRef.current++, role: 'assistant', text: reply },
        ]);
        void speakText(reply, replyLang);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to assistant API.';
      setError(msg);
    } finally {
      setThinking(false);
    }
  };

  const handleAudioRecorded = async (blob: Blob, mimeType: string) => {
    if (blob.size < 100) {
      setError(t.voice.noSpeechHeard);
      return;
    }

    setThinking(true);
    setError('');
    try {
      const activeLang = languageRef.current;
      const priorHistory = transcriptsRef.current.slice(-10).map((item) => ({
        role: item.role,
        text: item.text,
      }));
      const audioBase64 = await blobToBase64(blob);
      const resp = await fetch('/api/voice-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          language: activeLang,
          history: priorHistory,
        }),
      });
      const raw = await resp.text();
      let data: {
        transcript?: string;
        reply?: string;
        replyLanguage?: string;
        error?: string;
      } = {};
      try {
        data = JSON.parse(raw) as typeof data;
      } catch {
        throw new Error('Voice server busy. Please speak again or type below.');
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to process voice right now.');
      }
      const transcript = (data.transcript || '').trim();
      const reply = (data.reply || '').trim();
      if (!transcript) {
        setError(t.voice.noSpeechHeard);
        return;
      }

      const replyLang: SupportedLanguage =
        data.replyLanguage === 'kn' || data.replyLanguage === 'hi' || data.replyLanguage === 'en'
          ? data.replyLanguage
          : activeLang;

      setTranscripts((prev) => [
        ...prev.slice(-16),
        { id: entryIdRef.current++, role: 'user', text: transcript },
        ...(reply ? [{ id: entryIdRef.current++, role: 'assistant' as const, text: reply }] : []),
      ]);
      if (reply) {
        void speakText(reply, replyLang);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.voice.noSpeechHeard);
    } finally {
      setTranscribing(false);
      setThinking(false);
    }
  };

  const startWebSpeechFallback = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(t.voice.micDenied);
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
      recognition.lang = langMap[languageRef.current] || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          void sendToAssistant(transcript);
        }
      };
      recognition.onerror = (e: any) => {
        setListening(false);
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          setError(t.voice.micDenied);
        } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
          setError(t.voice.noSpeechHeard);
        }
      };
      recognition.onend = () => setListening(false);

      recognition.start();
    } catch {
      setListening(false);
      setError(t.voice.micDenied);
    }
  };

  const startListening = async () => {
    setError('');
    stopSpeaking();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startWebSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 16000,
        ...(chosenType ? { mimeType: chosenType } : {}),
      };
      const recorder = new MediaRecorder(stream, recorderOptions);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalType = recorder.mimeType || chosenType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalType });
        audioChunksRef.current = [];
        cleanupMediaRecorder();
        setListening(false);
        void handleAudioRecorded(blob, finalType);
      };

      recorder.start(160);
      setListening(true);

      // Auto-send promptly after the user finishes speaking
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);
          let hasSpoken = false;
          let speechFrames = 0;
          let silentSince: number | null = null;
          const startedAt = Date.now();

          silenceMonitorRef.current = window.setInterval(() => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
            analyser.getByteTimeDomainData(buf);
            let sumSq = 0;
            for (let i = 0; i < buf.length; i++) {
              const norm = (buf[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / buf.length);
            if (rms > 0.024) {
              speechFrames += 1;
              if (speechFrames >= 2) hasSpoken = true;
              silentSince = null;
            } else if (hasSpoken && Date.now() - startedAt > 550) {
              if (silentSince === null) {
                silentSince = Date.now();
              } else if (Date.now() - silentSince >= 650) {
                mediaRecorderRef.current.stop();
              }
            }
          }, 100);
        }
      } catch {
        // Fallback to manual Stop & Send button if Web Audio analyser is unavailable
      }

      recordTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 15000);
    } catch {
      cleanupMediaRecorder();
      setListening(false);
      setError(t.voice.micDenied);
    }
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupMediaRecorder();
        setListening(false);
      }
      return;
    }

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
    setError('');
    stopSpeaking();
    const greeting = GREETING_MAP[language] || GREETING_MAP.en;
    setTranscripts([{ id: entryIdRef.current++, role: 'assistant', text: greeting }]);
    void speakText(greeting, language);
  };

  const handleEndSession = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.onstop = null;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    cleanupMediaRecorder();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
    setTranscribing(false);
    setThinking(false);
    stopSpeaking();
    setActive(false);
    setTranscripts([]);
    setError('');
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || thinking || transcribing) return;
    setTextInput('');
    void sendToAssistant(trimmed);
  };

  const isBusy = thinking || transcribing;

  return (
    <div className="no-print fixed bottom-5 right-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--rw-accent-border)] bg-[var(--rw-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--rw-accent-soft)] shadow-lg transition-colors hover:bg-[var(--rw-surface-sub)]"
        >
          <AudioLines className="h-4 w-4 text-[var(--rw-accent-soft)]" />
          <span>{t.voice.openButton}</span>
        </button>
      ) : (
        <section
          aria-label={t.voice.title}
          className="w-[340px] sm:w-[380px] rounded-xl border border-[var(--rw-border-strong)] bg-[var(--rw-surface)] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--rw-border)] bg-[var(--rw-surface-sub)] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <AudioLines className="h-4 w-4 text-[var(--rw-accent-soft)] shrink-0" />
                <h2 className="font-display text-sm font-semibold text-[var(--rw-text)] truncate">
                  {t.voice.title}
                </h2>
              </div>
              <p className="text-[11px] text-[var(--rw-text-muted)] truncate">{t.voice.subtitle}</p>
            </div>
            <button
              type="button"
              aria-label={t.voice.close}
              onClick={() => {
                handleEndSession();
                setOpen(false);
              }}
              className="rounded-lg p-1.5 text-[var(--rw-text-muted)] hover:bg-[var(--rw-surface-hover)] hover:text-[var(--rw-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3">
            {!active ? (
              <div className="py-6 text-center space-y-4">
                <p className="text-xs text-[var(--rw-text-body)] leading-relaxed px-2">
                  {t.voice.idle}
                </p>
                <button
                  type="button"
                  onClick={handleStartSession}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--rw-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--rw-accent-ink)] transition-colors hover:bg-[var(--rw-accent-hover)]"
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
                        ? 'text-[var(--rw-accent-soft)] font-medium animate-pulse'
                        : transcribing || thinking
                          ? 'text-[var(--rw-warn-text)] font-medium animate-pulse'
                          : speaking
                            ? 'text-[var(--rw-secondary-soft)] font-medium'
                            : 'text-[var(--rw-text-muted)]'
                    }
                  >
                    {listening
                      ? t.voice.listening
                      : transcribing
                        ? t.voice.transcribing
                        : thinking
                          ? t.voice.thinking
                          : speaking
                            ? t.voice.speaking
                            : t.voice.readyHint}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !voiceMuted;
                      setVoiceMuted(nextMuted);
                      if (nextMuted) stopSpeaking();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--rw-text-muted)] hover:text-[var(--rw-text)]"
                  >
                    {voiceMuted ? (
                      <VolumeX className="h-3.5 w-3.5 text-[var(--rw-warn-icon)]" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-[var(--rw-accent-soft)]" />
                    )}
                    {voiceMuted ? t.voice.voiceMuted : t.voice.voiceActive}
                  </button>
                </div>

                {transcripts.length > 0 && (
                  <div className="max-h-52 overflow-y-auto space-y-2.5 rounded-lg border border-[var(--rw-border)] bg-[var(--rw-surface-sub)] p-3 text-xs">
                    {transcripts.map((entry) => (
                      <div key={entry.id} className="space-y-0.5">
                        <span
                          className={`font-semibold ${
                            entry.role === 'user'
                              ? 'text-[var(--rw-secondary-soft)]'
                              : 'text-[var(--rw-accent-soft)]'
                          }`}
                        >
                          {entry.role === 'user' ? t.voice.youLabel : t.voice.assistantLabel}:
                        </span>{' '}
                        <span className="text-[var(--rw-text)] leading-relaxed">{entry.text}</span>
                      </div>
                    ))}
                    {(thinking || transcribing) && (
                      <p className="text-[11px] text-[var(--rw-text-muted)] italic">
                        {transcribing ? t.voice.transcribing : t.voice.thinking}
                      </p>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}

                {error && (
                  <div className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
                    {error}
                  </div>
                )}

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={listening ? stopListening : () => void startListening()}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                      listening
                        ? 'bg-[var(--rw-warn-icon)] text-white hover:opacity-90'
                        : 'bg-[var(--rw-accent)] text-[var(--rw-accent-ink)] hover:bg-[var(--rw-accent-hover)]'
                    }`}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {listening ? t.voice.stopAndSend : t.voice.tapToSpeak}
                  </button>
                  <button
                    type="button"
                    onClick={handleEndSession}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--rw-err-text)] hover:opacity-90"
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
                    disabled={isBusy}
                    className="flex-1 rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] px-3 py-2 text-xs text-[var(--rw-text)] placeholder:text-[var(--rw-text-muted)] focus:border-[var(--rw-accent)] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    aria-label={t.voice.sendText}
                    disabled={isBusy || !textInput.trim()}
                    className="inline-flex items-center justify-center rounded-lg bg-[var(--rw-secondary)] px-3 py-2 text-xs font-semibold text-[var(--rw-secondary-ink)] hover:bg-[var(--rw-secondary-hover)] disabled:opacity-60"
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
