import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { hashPin } from '../services/storageService';

interface PinLockScreenProps {
  userName: string;
  expectedPinHash: string;
  onUnlock: () => void;
}

export function PinLockScreen({ userName, expectedPinHash, onUnlock }: PinLockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleDigit = async (digit: string) => {
    if (checking || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(null);

    if (next.length === 4) {
      setChecking(true);
      try {
        const hashed = await hashPin(next);
        if (hashed === expectedPinHash) {
          onUnlock();
        } else {
          setError('Wrong PIN. Please try again.');
          setPin('');
        }
      } finally {
        setChecking(false);
      }
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 sm:p-8 shadow-xl border-2 border-slate-200 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-100 text-teal-800">
          <Lock className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Enter Family PIN</h1>
        <p className="mt-1 text-base text-slate-600">{userName}</p>

        {/* PIN Dots */}
        <div className="mt-6 flex justify-center gap-4" aria-label={`Entered ${pin.length} of 4 digits`}>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-5 w-5 rounded-full border-2 ${
                idx < pin.length
                  ? 'border-teal-700 bg-teal-700'
                  : 'border-slate-300 bg-white'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="mt-3 text-base font-bold text-red-700" role="alert">
            {error}
          </p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[60px] rounded-2xl border-2 border-slate-200 bg-slate-50 text-2xl font-extrabold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="min-h-[60px] rounded-2xl border-2 border-slate-200 bg-slate-50 text-2xl font-extrabold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((prev) => prev.slice(0, -1))}
            aria-label="Backspace"
            className="flex min-h-[60px] items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
          >
            <Delete className="h-7 w-7" />
          </button>
        </div>
      </div>
    </div>
  );
}
