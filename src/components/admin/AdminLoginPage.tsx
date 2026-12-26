import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest, setAdminToken } from '../../lib/api';

interface AdminSession {
  id: string;
  email: string;
  name: string;
  role: 'admin';
}

interface AdminLoginPageProps {
  onAuthenticated: (admin: AdminSession) => void;
  onBackHome: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onAuthenticated,
  onBackHome,
}) => {
  const [checking, setChecking] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{
      setupRequired: boolean;
      authenticated: boolean;
      admin: AdminSession | null;
    }>('/api/auth/status')
      .then((res) => {
        if (res.authenticated && res.admin) {
          onAuthenticated(res.admin);
          return;
        }
        setSetupRequired(res.setupRequired);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (setupRequired) {
        const res = await apiRequest<{ admin: AdminSession; token: string }>('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
        });
        setAdminToken(res.token);
        onAuthenticated(res.admin);
      } else {
        const res = await apiRequest<{ admin: AdminSession; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        setAdminToken(res.token);
        onAuthenticated(res.admin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFCF7] flex flex-col items-center justify-center p-5">
      <div className="w-full max-w-md space-y-6">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#595552] hover:text-[#292929] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Beautique website
        </button>

        <div className="bg-white rounded-2xl border border-[#E8DFD5] p-8 shadow-soft space-y-6">
          <div className="text-center space-y-2">
            <div className="font-serif text-3xl font-semibold text-[#292929]">
              Beautique
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-[#B76E79]">
              {setupRequired ? <ShieldCheck className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {setupRequired ? 'First-Run Admin Setup' : 'Administrator Sign In'}
            </div>
            <p className="text-xs text-[#595552] leading-relaxed">
              {setupRequired
                ? 'No administrator account exists yet. Create your initial password securely — this setup form locks immediately after completion.'
                : 'Sign in with your administrator email and password to manage bookings, staff, customers, and settings.'}
            </p>
          </div>

          {checking ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-[#595552]">
              <Loader2 className="w-4 h-4 animate-spin text-[#B76E79]" />
              Checking authentication status...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-[#FCEEEE] border border-[#EAC2C2] text-xs text-[#8A2E2E] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {setupRequired && (
                <div>
                  <label htmlFor="adm-name" className="block text-xs font-semibold text-[#292929] mb-1.5">
                    Administrator Name
                  </label>
                  <input
                    id="adm-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Salon Owner"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] focus:border-[#B76E79]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="adm-email" className="block text-xs font-semibold text-[#292929] mb-1.5">
                  Email Address
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@beautique.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] focus:border-[#B76E79]"
                />
              </div>

              <div>
                <label htmlFor="adm-pass" className="block text-xs font-semibold text-[#292929] mb-1.5">
                  Password {setupRequired ? '(min. 8 characters)' : ''}
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  minLength={setupRequired ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E8DFD5] focus:border-[#B76E79]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#292929] text-white text-sm font-medium hover:bg-[#B76E79] transition-smooth disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {setupRequired ? 'Create Administrator Account' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
