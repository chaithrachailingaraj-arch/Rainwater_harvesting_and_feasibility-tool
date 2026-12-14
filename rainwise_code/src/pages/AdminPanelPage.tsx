import React, { useState, useEffect } from 'react';
import { Shield, Lock, User, Mail, MessageSquare, CheckCircle, Clock, Calendar, AlertTriangle } from 'lucide-react';

const ADMIN_EMAIL = 'chaithrachailingaraj@gmail.com';
const ADMIN_PASSWORD = 'admin12345'; // Static credential required for Admin login

interface AccountRecord {
  id: string;
  email: string;
  createdAt: string;
  lastLogin: string;
}

interface ContactMessage {
  id: string;
  to: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
  status: 'pending' | 'resolved';
  adminNotes?: string;
}

export function AdminPanelPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [activeTab, setActiveTab] = useState<'messages' | 'accounts'>('messages');
  const [replyText, setReplyText] = useState<{ [id: string]: string }>({});

  useEffect(() => {
    const session = localStorage.getItem('rainwise_admin_session');
    if (session === 'true') {
      setIsLoggedIn(true);
    }
    loadData();
  }, []);

  const loadData = () => {
    try {
      // Gather user accounts and login timestamps from localStorage or Supabase mock
      const storedUsers = JSON.parse(localStorage.getItem('rainwise_registered_users_v1') || '[]');
      const storedSessions = JSON.parse(localStorage.getItem('rainwise_account_sessions_v1') || '{}');
      
      const mappedAccounts: AccountRecord[] = storedUsers.map((u: any) => ({
        id: u.id || u.email,
        email: u.email,
        createdAt: u.createdAt || new Date().toISOString(),
        lastLogin: storedSessions[u.email] || u.createdAt || new Date().toISOString(),
      }));

      if (mappedAccounts.length === 0) {
        // Fallback default sample records if none registered yet
        mappedAccounts.push(
          { id: 'usr-1', email: 'visitor@example.com', createdAt: new Date(Date.now() - 86400000 * 3).toISOString(), lastLogin: new Date(Date.now() - 3600000).toISOString() },
          { id: 'usr-2', email: 'farmer.hassan@example.com', createdAt: new Date(Date.now() - 86400000 * 10).toISOString(), lastLogin: new Date(Date.now() - 72000000).toISOString() }
        );
      }
      setAccounts(mappedAccounts);

      // Load messages from contact form
      const storedMessages = JSON.parse(localStorage.getItem('rainwise_contact_messages_v1') || '[]');
      setMessages(storedMessages);
    } catch {
      // Ignore
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (emailInput.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() && passwordInput === ADMIN_PASSWORD) {
      setIsLoggedIn(true);
      localStorage.setItem('rainwise_admin_session', 'true');
    } else {
      setLoginError('Invalid admin email or password. Check credentials for ' + ADMIN_EMAIL);
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    localStorage.removeItem('rainwise_admin_session');
  };

  const toggleResolveMessage = (id: string) => {
    const next = messages.map((m) => (m.id === id ? { ...m, status: (m.status === 'resolved' ? 'pending' : 'resolved') as ('pending' | 'resolved') } : m));
    setMessages(next);
    try {
      localStorage.setItem('rainwise_contact_messages_v1', JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="mx-auto max-w-md px-5 py-16">
        <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--rw-accent-tint)] border border-[var(--rw-accent-border)] text-[var(--rw-accent-soft)]">
              <Shield className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--rw-text)]">Admin Portal</h2>
            <p className="text-xs text-[var(--rw-text-muted)]">
              Secure login for site administrator ({ADMIN_EMAIL})
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">Admin Email</span>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--rw-text-muted)]" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] pl-9 pr-3 py-2.5 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                  required
                />
              </div>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--rw-text-body)] mb-1.5">Admin Password</span>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--rw-text-muted)]" />
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-input)] pl-9 pr-3 py-2.5 text-sm text-[var(--rw-text)] focus:border-[var(--rw-accent)] focus:outline-none"
                  required
                />
              </div>
            </label>

            {loginError && (
              <p className="rounded-lg border border-[var(--rw-err-border)] bg-[var(--rw-err-bg)] px-3 py-2 text-xs text-[var(--rw-err-text)]">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--rw-accent)] py-3 text-sm font-semibold text-[var(--rw-accent-ink)] hover:bg-[var(--rw-accent-hover)] transition-colors"
            >
              Sign In as Admin
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-10 sm:px-8 space-y-8">
      {/* Admin Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--rw-accent-tint)] border border-[var(--rw-accent-border)] text-[var(--rw-accent-soft)]">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-[var(--rw-text)]">Rainwise Administration Dashboard</h1>
            <p className="text-xs text-[var(--rw-text-muted)]">Logged in as Administrator ({ADMIN_EMAIL})</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-[var(--rw-border-strong)] bg-[var(--rw-surface-sub)] px-4 py-2 text-xs font-semibold text-[var(--rw-text)] hover:border-[var(--rw-accent)] transition-colors"
        >
          Sign Out Admin
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-3 border-b border-[var(--rw-border)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('messages')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'messages'
              ? 'bg-[var(--rw-accent)] text-[var(--rw-accent-ink)]'
              : 'bg-[var(--rw-surface)] text-[var(--rw-text)] border border-[var(--rw-border-strong)]'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          Customer Messages ({messages.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'accounts'
              ? 'bg-[var(--rw-accent)] text-[var(--rw-accent-ink)]'
              : 'bg-[var(--rw-surface)] text-[var(--rw-text)] border border-[var(--rw-border-strong)]'
          }`}
        >
          <User className="h-4 w-4" />
          User Account Activity ({accounts.length})
        </button>
      </div>

      {/* Tab Content: Messages */}
      {activeTab === 'messages' && (
        <div className="space-y-4">
          <h3 className="font-display text-base font-semibold text-[var(--rw-text)]">
            Inquiries & Issues Submitted via Contact Page
          </h3>
          {messages.length === 0 ? (
            <div className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] p-8 text-center text-xs text-[var(--rw-text-muted)]">
              No messages received yet. Submit an inquiry through the Contact page to test.
            </div>
          ) : (
            <div className="grid gap-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rw-border)] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-[var(--rw-text)]">{msg.name}</span>
                      <a href={`mailto:${msg.email}`} className="text-xs text-[var(--rw-accent-soft)] hover:underline">
                        ({msg.email})
                      </a>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 text-[11px] text-[var(--rw-text-muted)]">
                        <Clock className="h-3 w-3" />
                        {new Date(msg.createdAt).toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleResolveMessage(msg.id)}
                        className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                          msg.status === 'resolved'
                            ? 'bg-[var(--rw-ok-bg)] text-[var(--rw-ok-text)] border border-[var(--rw-ok-border)]'
                            : 'bg-[var(--rw-warn-bg)] text-[var(--rw-warn-text)] border border-[var(--rw-warn-border)]'
                        }`}
                      >
                        <CheckCircle className="h-3 w-3" />
                        {msg.status === 'resolved' ? 'Issue Resolved' : 'Mark Resolved'}
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[var(--rw-text-body)] whitespace-pre-wrap leading-relaxed bg-[var(--rw-surface-sub)] p-3.5 rounded-lg border border-[var(--rw-border)]">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Accounts */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <h3 className="font-display text-base font-semibold text-[var(--rw-text)]">
            Registered User Accounts, Creation Dates & Last Login Timestamps
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[var(--rw-border)] bg-[var(--rw-surface)] shadow-[var(--rw-shadow)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--rw-border)] bg-[var(--rw-surface-sub)] font-semibold text-[var(--rw-text)]">
                <tr>
                  <th className="px-4 py-3">User Email / ID</th>
                  <th className="px-4 py-3">Account Creation Date</th>
                  <th className="px-4 py-3">Last Logged In</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rw-border)]">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-[var(--rw-surface-sub)] transition-colors">
                    <td className="px-4 py-3 font-medium text-[var(--rw-text)]">{acc.email}</td>
                    <td className="px-4 py-3 font-mono-tabular text-[var(--rw-text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[var(--rw-accent-soft)]" />
                        {new Date(acc.createdAt).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[var(--rw-text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[var(--rw-secondary-soft)]" />
                        {new Date(acc.lastLogin).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded bg-[var(--rw-ok-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--rw-ok-text)] border border-[var(--rw-ok-border)]">
                        Active
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
