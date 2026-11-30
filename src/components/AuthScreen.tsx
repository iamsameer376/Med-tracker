import { useState } from 'react';
import { Pill, ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthScreenProps {
  onUseLocalMode: () => void;
  onAuthenticated: () => void;
}

export function AuthScreen({ onUseLocalMode, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: name.trim() || 'Family Member' },
          },
        });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          onAuthenticated();
        } else {
          setMessage('Account created! Please check your email to confirm, then sign in.');
          setMode('signin');
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        onAuthenticated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-[#F8FAFC] p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-xl border-2 border-slate-200">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-700 text-white">
            <Pill className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Simple Medicine &amp; Meal Tracker
            </h1>
            <p className="text-sm font-semibold text-slate-600">
              Easy daily reminders &amp; history
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`min-h-[46px] rounded-xl text-base font-bold ${
              mode === 'signin' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-700'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`min-h-[46px] rounded-xl text-base font-bold ${
              mode === 'signup' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-700'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'signup' && (
            <label className="block text-base font-bold text-slate-800">
              Your Name
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Grandma / Grandpa"
                className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-lg"
              />
            </label>
          )}

          <label className="block text-base font-bold text-slate-800">
            Email Address
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-lg"
            />
          </label>

          <label className="block text-base font-bold text-slate-800">
            Password
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="mt-1.5 w-full rounded-2xl border-2 border-slate-300 px-4 py-3 text-lg"
            />
          </label>

          {error && (
            <p className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-base font-bold text-red-800">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-base font-bold text-green-800">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3 text-lg font-extrabold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <span>
              {loading
                ? 'Please wait...'
                : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
            </span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 border-t border-slate-200 pt-5">
          <button
            type="button"
            onClick={onUseLocalMode}
            className="min-h-[52px] w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
          >
            Continue Offline on This Device
          </button>
        </div>
      </div>
    </div>
  );
}
