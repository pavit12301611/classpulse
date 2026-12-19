import { useEffect, useState } from 'react';

interface NetworkInfo {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function detectDataSaver(): { active: boolean; reason: string } {
  if (typeof window === 'undefined') return { active: false, reason: 'normal' };
  const conn = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  if (conn?.saveData) return { active: true, reason: 'Browser Data Saver is ON' };
  if (conn?.effectiveType && ['slow-2g', '2g'].includes(conn.effectiveType)) {
    return { active: true, reason: `Slow network (${conn.effectiveType})` };
  }
  return { active: false, reason: 'Normal connection' };
}

export function useDataSaver(): { active: boolean; reason: string } {
  const [state, setState] = useState(detectDataSaver);

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: NetworkInfo }).connection;
    if (!conn?.addEventListener) return;
    const onChange = () => setState(detectDataSaver());
    conn.addEventListener('change', onChange);
    return () => conn.removeEventListener?.('change', onChange);
  }, []);

  return state;
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}
