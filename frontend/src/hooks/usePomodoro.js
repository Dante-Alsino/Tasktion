import { useCallback, useEffect, useRef, useState } from 'react';

export function formatTimerSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function usePomodoro({
  focusMinutes = 25,
  breakMinutes = 5,
  onFocusComplete = null,
  onBreakComplete = null,
} = {}) {
  const safeFocusSec = Math.max(1, Number(focusMinutes) || 25) * 60;
  const safeBreakSec = Math.max(1, Number(breakMinutes) || 5) * 60;

  const [phase, setPhase] = useState('focus'); // 'focus' | 'break'
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused'
  const [secondsLeft, setSecondsLeft] = useState(safeFocusSec);
  const [completedSessions, setCompletedSessions] = useState(0);

  const onFocusCompleteRef = useRef(onFocusComplete);
  const onBreakCompleteRef = useRef(onBreakComplete);

  useEffect(() => {
    onFocusCompleteRef.current = onFocusComplete;
    onBreakCompleteRef.current = onBreakComplete;
  }, [onFocusComplete, onBreakComplete]);

  // Sincroniza duração se o usuário alterar `pomodoro_minutes` enquanto o timer está parado
  const prevFocusSecRef = useRef(safeFocusSec);
  useEffect(() => {
    if (prevFocusSecRef.current !== safeFocusSec) {
      prevFocusSecRef.current = safeFocusSec;
      if (status === 'idle' && phase === 'focus') {
        setSecondsLeft(safeFocusSec);
      }
    }
  }, [phase, safeFocusSec, status]);

  const transitionPhase = useCallback(
    (currentPhase) => {
      if (currentPhase === 'focus') {
        setCompletedSessions((prev) => prev + 1);
        setPhase('break');
        setSecondsLeft(safeBreakSec);
        setStatus('idle');
        if (onFocusCompleteRef.current) {
          onFocusCompleteRef.current();
        }
      } else {
        setPhase('focus');
        setSecondsLeft(safeFocusSec);
        setStatus('idle');
        if (onBreakCompleteRef.current) {
          onBreakCompleteRef.current();
        }
      }
    },
    [safeBreakSec, safeFocusSec]
  );

  useEffect(() => {
    if (status !== 'running') {
      return undefined;
    }

    const timerId = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerId);
          // Dispara transição imediatamente ao atingir 0
          queueMicrotask(() => transitionPhase(phase));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timerId);
    };
  }, [phase, status, transitionPhase]);

  const start = useCallback(() => {
    setStatus('running');
  }, []);

  const pause = useCallback(() => {
    setStatus((prev) => (prev === 'running' ? 'paused' : prev));
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setSecondsLeft(phase === 'focus' ? safeFocusSec : safeBreakSec);
  }, [phase, safeBreakSec, safeFocusSec]);

  const skip = useCallback(() => {
    transitionPhase(phase);
  }, [phase, transitionPhase]);

  const switchPhase = useCallback(
    (nextPhase) => {
      const target = nextPhase === 'break' ? 'break' : 'focus';
      setStatus('idle');
      setPhase(target);
      setSecondsLeft(target === 'focus' ? safeFocusSec : safeBreakSec);
    },
    [safeBreakSec, safeFocusSec]
  );

  const totalPhaseSeconds = phase === 'focus' ? safeFocusSec : safeBreakSec;
  const elapsedSeconds = Math.max(0, totalPhaseSeconds - secondsLeft);
  const progressPercent = Math.min(
    100,
    Math.round((elapsedSeconds / Math.max(1, totalPhaseSeconds)) * 100)
  );

  return {
    phase,
    status,
    secondsLeft,
    totalPhaseSeconds,
    progressPercent,
    formattedTime: formatTimerSeconds(secondsLeft),
    completedSessions,
    isRunning: status === 'running',
    start,
    pause,
    reset,
    skip,
    switchPhase,
  };
}
