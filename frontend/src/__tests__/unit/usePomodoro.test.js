import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import usePomodoro, { formatTimerSeconds } from '../../hooks/usePomodoro';

describe('usePomodoro state machine (with fake timers)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats MM:SS cleanly', () => {
    expect(formatTimerSeconds(1500)).toBe('25:00');
    expect(formatTimerSeconds(65)).toBe('01:05');
    expect(formatTimerSeconds(0)).toBe('00:00');
  });

  it('counts down, pauses, resumes, resets, and transitions focus -> break -> focus', async () => {
    const onFocusComplete = vi.fn();
    const onBreakComplete = vi.fn();

    const { result } = renderHook(() =>
      usePomodoro({
        focusMinutes: 1,
        breakMinutes: 5,
        onFocusComplete,
        onBreakComplete,
      })
    );

    expect(result.current.phase).toBe('focus');
    expect(result.current.status).toBe('idle');
    expect(result.current.formattedTime).toBe('01:00');
    expect(result.current.completedSessions).toBe(0);

    // Iniciar contagem regressiva e avançar 10 segundos
    act(() => {
      result.current.start();
    });
    expect(result.current.isRunning).toBe(true);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current.formattedTime).toBe('00:50');

    // Pausar e confirmar que o relógio não anda
    act(() => {
      result.current.pause();
    });
    expect(result.current.status).toBe('paused');

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(result.current.formattedTime).toBe('00:50');

    // Reiniciar volta para 01:00 em idle
    act(() => {
      result.current.reset();
    });
    expect(result.current.status).toBe('idle');
    expect(result.current.formattedTime).toBe('01:00');

    // Concluir ciclo completo de foco (60s) -> transição automática para descanso (05:00)
    act(() => {
      result.current.start();
    });
    await act(async () => {
      vi.advanceTimersByTime(60_000);
      await Promise.resolve();
    });

    expect(onFocusComplete).toHaveBeenCalledTimes(1);
    expect(result.current.completedSessions).toBe(1);
    expect(result.current.phase).toBe('break');
    expect(result.current.status).toBe('idle');
    expect(result.current.formattedTime).toBe('05:00');

    // Pular descanso retorna ao foco
    act(() => {
      result.current.skip();
    });
    expect(onBreakComplete).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('focus');
    expect(result.current.formattedTime).toBe('01:00');
  });
});
