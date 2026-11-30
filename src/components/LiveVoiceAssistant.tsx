import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, PhoneOff, Send, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface TranscriptEntry {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}

function floatTo16BitPcmBase64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decode24kPcmToAudioBuffer(ctx: AudioContext, base64: string): AudioBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
  const channel = audioBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channel[i] = view.getInt16(i * 2, true) / 32768;
  }
  return audioBuffer;
}

export function LiveVoiceAssistant() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef(false);
  const entryIdRef = useRef(1);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopPlaybackQueue = () => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  };

  const cleanupSession = () => {
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }

    setStatus('idle');
  };

  useEffect(() => {
    return () => {
      cleanupSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const appendTranscript = (role: 'user' | 'assistant', chunk: string) => {
    const trimmed = chunk;
    if (!trimmed) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text}${trimmed}` }];
      }
      return [...prev.slice(-14), { id: entryIdRef.current++, role, text: trimmed }];
    });
  };

  const handleStart = async () => {
    cleanupSession();
    setError('');
    setStatus('connecting');
    setMuted(false);
    mutedRef.current = false;

    try {
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      if (outputCtx.state === 'suspended') await outputCtx.resume();

      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      let micStream: MediaStream | null = null;
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamRef.current = micStream;
        } catch (micErr) {
          setError(
            micErr instanceof Error
              ? `${micErr.message}. You can still send typed messages below.`
              : 'Microphone access unavailable. You can still send typed messages below.',
          );
          setMuted(true);
          mutedRef.current = true;
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-voice`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (micStream && inputCtxRef.current) {
          const source = inputCtxRef.current.createMediaStreamSource(micStream);
          const processor = inputCtxRef.current.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          source.connect(processor);
          processor.connect(inputCtxRef.current.destination);

          processor.onaudioprocess = (event) => {
            if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
            const channelData = event.inputBuffer.getChannelData(0);
            const base64 = floatTo16BitPcmBase64(channelData);
            ws.send(JSON.stringify({ audio: base64 }));
          };
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.ready) {
            setStatus('connected');
          }
          if (msg.error) {
            setError(msg.error);
            cleanupSession();
            return;
          }
          if (msg.inputTranscript) {
            appendTranscript('user', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTranscript('assistant', msg.outputTranscript);
          }
          if (msg.interrupted) {
            stopPlaybackQueue();
          }
          if (msg.audio && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const buffer = decode24kPcmToAudioBuffer(ctx, msg.audio);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            source.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;

            activeSourcesRef.current.add(source);
            source.onended = () => {
              activeSourcesRef.current.delete(source);
            };
          }
        } catch {
          // Ignore unparseable frames
        }
      };

      ws.onerror = () => {
        setError('Unable to reach the live voice WebSocket endpoint.');
        cleanupSession();
      };

      ws.onclose = () => {
        setStatus((curr) => (curr !== 'idle' ? 'idle' : curr));
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start voice conversation.');
      cleanupSession();
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: trimmed }));
    appendTranscript('user', trimmed);
    setTextInput('');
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
          className="w-[330px] sm:w-[370px] rounded-xl border border-slate-700/90 bg-[#0E1730] shadow-2xl shadow-black/60 overflow-hidden"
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
                cleanupSession();
                setOpen(false);
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span
                className={
                  status === 'connected'
                    ? muted
                      ? 'text-amber-300 font-medium'
                      : 'text-emerald-300 font-medium'
                    : status === 'connecting'
                      ? 'text-cyan-300 font-medium'
                      : 'text-slate-400'
                }
              >
                {status === 'connected'
                  ? muted
                    ? t.voice.muted
                    : t.voice.listening
                  : status === 'connecting'
                    ? t.voice.connecting
                    : t.voice.idle}
              </span>
            </div>

            {transcripts.length > 0 && (
              <div className="max-h-44 overflow-y-auto space-y-2 rounded-lg border border-slate-800 bg-[#070D1F] p-3 text-xs">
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
            <div className="flex flex-wrap items-center gap-2">
              {status === 'idle' ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
                >
                  <Mic className="h-4 w-4" />
                  {t.voice.startBtn}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setMuted((v) => !v)}
                    disabled={status !== 'connected'}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#091124] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 disabled:opacity-50"
                  >
                    {muted ? <MicOff className="h-3.5 w-3.5 text-amber-300" /> : <Mic className="h-3.5 w-3.5 text-cyan-300" />}
                    {muted ? t.voice.unmuteBtn : t.voice.muteBtn}
                  </button>
                  <button
                    type="button"
                    onClick={cleanupSession}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    <PhoneOff className="h-3.5 w-3.5" />
                    {t.voice.stopBtn}
                  </button>
                </>
              )}
            </div>

            {status === 'connected' && (
              <form onSubmit={handleSendText} className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={t.voice.textPlaceholder}
                  className="flex-1 rounded-lg border border-slate-700 bg-[#070D1F] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                />
                <button
                  type="submit"
                  aria-label={t.voice.sendText}
                  className="inline-flex items-center justify-center rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
