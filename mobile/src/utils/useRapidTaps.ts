import { useRef } from 'react';

export function useRapidTaps(required: number, onComplete: () => void) {
  const taps = useRef<number[]>([]);
  return () => {
    const now = Date.now();
    taps.current = taps.current.filter(time => now - time <= 3000);
    taps.current.push(now);
    if (taps.current.length >= required) {
      taps.current = [];
      onComplete();
    }
  };
}
