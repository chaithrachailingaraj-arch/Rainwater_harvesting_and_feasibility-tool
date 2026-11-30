import React, { useState } from 'react';
import { CheckCircle2, Mail, Phone, Send, User } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const CONTACT_NAME = 'Chaithra';
const CONTACT_EMAIL = 'lingarajuchai@gmail.com';
const CONTACT_PHONE = '987654321';

export function ContactSection() {
  const { t } = useLanguage();
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [messageText, setMessageText] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitted(false);
    if (!senderName.trim() || !senderEmail.trim() || !messageText.trim()) {
      setError(t.contact.errRequired);
      return;
    }

    try {
      const storageKey = 'rainwise_contact_messages_v1';
      const existing = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const next = [
        {
          id: `msg-${Date.now()}`,
          to: CONTACT_EMAIL,
          name: senderName.trim(),
          email: senderEmail.trim(),
          message: messageText.trim(),
          createdAt: new Date().toISOString(),
        },
        ...(Array.isArray(existing) ? existing : []),
      ].slice(0, 20);
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Non-blocking storage safeguard
    }

    setSubmitted(true);
    setSenderName('');
    setSenderEmail('');
    setMessageText('');
  };

  const mailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    `Rainwise Inquiry from ${senderName.trim() || 'Visitor'}`,
  )}&body=${encodeURIComponent(messageText.trim())}`;

  return (
    <section
      id="contact"
      aria-label={t.contact.title}
      className="mx-auto max-w-[1240px] px-5 py-12 sm:px-8"
    >
      <div className="rounded-xl border border-slate-800/90 bg-[#0E1730] p-6 sm:p-8 grid gap-8 lg:grid-cols-12 items-start">
        {/* Direct Contact Card for Chaithra */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-medium text-cyan-300">{t.contact.kicker}</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
              {t.contact.title}
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              {t.contact.subtitle}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#091124] p-5 space-y-4">
            <div className="flex items-center gap-3 border-b border-slate-800/80 pb-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shrink-0">
                <User className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-base font-semibold text-slate-50">{CONTACT_NAME}</p>
                <p className="text-xs text-slate-400">{t.contact.coordinatorRole}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="h-4 w-4 text-cyan-300 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400">{t.contact.emailLabel}</p>
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="font-mono-tabular text-xs sm:text-sm font-medium text-cyan-200 hover:text-cyan-100 underline underline-offset-4 break-all"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="h-4 w-4 text-violet-300 mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400">{t.contact.phoneLabel}</p>
                  <a
                    href={`tel:${CONTACT_PHONE}`}
                    className="font-mono-tabular text-xs sm:text-sm font-medium text-slate-100 hover:text-cyan-200"
                  >
                    {CONTACT_PHONE}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Message Form */}
        <div className="lg:col-span-7 rounded-lg border border-slate-800 bg-[#091124] p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-slate-100">
            {t.contact.formTitle}
          </h3>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.contact.nameLabel}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder={t.contact.namePlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.contact.emailInputLabel}
                </span>
                <input
                  type="email"
                  maxLength={140}
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder={t.contact.emailPlaceholder}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
                />
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-300 mb-1.5">
                {t.contact.messageLabel}
              </span>
              <textarea
                rows={4}
                maxLength={1200}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={t.contact.messagePlaceholder}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1F] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 resize-y"
              />
            </label>

            {error && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            {submitted && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{t.contact.sentSuccess}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
              >
                <Send className="h-4 w-4" />
                {t.contact.sendBtn}
              </button>

              <a
                href={mailtoHref}
                className="text-xs font-medium text-cyan-300 hover:text-cyan-200 underline underline-offset-4"
              >
                {t.contact.openEmailClient} ({CONTACT_EMAIL})
              </a>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
