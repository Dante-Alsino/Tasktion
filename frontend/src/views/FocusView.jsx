import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useToast } from '../contexts/ToastContext';
import usePomodoro from '../hooks/usePomodoro';
import api from '../services/api';

function buildPendingList(tasks) {
  const items = [];
  for (const task of tasks || []) {
    if (task.status === 'Concluído') {
      continue;
    }
    for (const sub of task.subtasks || []) {
      if (!sub.completed) {
        const baseXp = sub.xp_reward ?? 10;
        const bonusXp = Math.round(baseXp * 0.15);
        items.push({
          subtaskId: sub.id,
          taskId: task.id,
          taskDisplayCode: task.display_code || task.id,
          taskTitle: task.title,
          taskDifficulty: task.difficulty,
          subtaskText: sub.text,
          estimatedMinutes: sub.estimated_minutes,
          isQuickWin:
            Boolean(sub.is_quick_win) ||
            (sub.estimated_minutes !== null &&
              sub.estimated_minutes !== undefined &&
              sub.estimated_minutes <= 5),
          baseXp,
          bonusXp,
          totalFocusXp: baseXp + bonusXp,
        });
      }
    }
  }
  return items;
}

export default function FocusView({
  tasks = [],
  pomodoroMinutes = 25,
  onFocusCompleted,
}) {
  const location = useLocation();
  const toast = useToast();

  const pendingSteps = useMemo(() => buildPendingList(tasks), [tasks]);
  const requestedSubtaskId = location.state?.subtaskId || null;

  const [recommendedSubtaskId, setRecommendedSubtaskId] = useState(null);
  const [recommendationReason, setRecommendationReason] = useState('');
  const [selectedSubtaskId, setSelectedSubtaskId] = useState(requestedSubtaskId);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/focus/recommendation')
      .then((reco) => {
        if (!active) {
          return;
        }
        if (reco?.has_recommendation && reco.subtask_id) {
          setRecommendedSubtaskId(reco.subtask_id);
          setRecommendationReason(reco.reason || '');
        } else {
          setRecommendedSubtaskId(null);
          setRecommendationReason('');
        }
      })
      .catch(() => {
        // Fallback silencioso para a ordem local de pendingSteps
      });

    return () => {
      active = false;
    };
  }, [tasks]);

  const activeStep = useMemo(() => {
    if (pendingSteps.length === 0) {
      return null;
    }
    if (selectedSubtaskId) {
      const explicit = pendingSteps.find((item) => item.subtaskId === selectedSubtaskId);
      if (explicit) {
        return explicit;
      }
    }
    if (recommendedSubtaskId) {
      const recommended = pendingSteps.find((item) => item.subtaskId === recommendedSubtaskId);
      if (recommended) {
        return recommended;
      }
    }
    return pendingSteps[0];
  }, [pendingSteps, recommendedSubtaskId, selectedSubtaskId]);

  const pomodoro = usePomodoro({
    focusMinutes: pomodoroMinutes,
    breakMinutes: 5,
    onFocusComplete: () => {
      toast.success('Sessão de foco concluída! Aproveite 5 min de pausa ou finalize seu passo.');
    },
    onBreakComplete: () => {
      toast.info('Pausa encerrada! Pronto para o próximo ciclo de foco.');
    },
  });

  const handleCompleteInFocus = async () => {
    if (!activeStep || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.post(`/focus/complete/${activeStep.subtaskId}`);
      toast.success(
        `Passo concluído em Foco! +${result.total_xp_awarded} XP (+${result.bonus_xp} XP bônus).`
      );
      if (onFocusCompleted) {
        onFocusCompleted(activeStep.taskId, activeStep.subtaskId, result);
      }
      setSelectedSubtaskId(null);
      pomodoro.reset();
    } catch (err) {
      toast.error(err?.detail || 'Não foi possível concluir o passo no Modo Foco.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeStep) {
    return (
      <section className="max-w-2xl mx-auto py-16 text-center flex flex-col items-center">
        <div className="w-20 h-20 rounded-3xl bg-primary-container/30 text-primary flex items-center justify-center mb-space-lg">
          <span className="material-symbols-outlined text-[42px]">verified</span>
        </div>
        <h2 className="font-display-sm text-display-sm text-on-surface mb-space-sm">
          Nenhum passo pendente para focar!
        </h2>
        <p className="font-body-lg text-body-lg text-outline max-w-md mb-space-lg">
          Você zerou seus passos ativos. Crie um novo objetivo no Quadro Kanban para ativar o Modo
          Foco IA com bônus de +15% XP.
        </p>
        <Link
          to="/"
          className="px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-colors"
        >
          Voltar ao Quadro Kanban
        </Link>
      </section>
    );
  }

  const circleCircumference = 2 * Math.PI * 92;
  const strokeOffset =
    circleCircumference - (circleCircumference * pomodoro.progressPercent) / 100;

  return (
    <section className="max-w-3xl mx-auto flex flex-col gap-space-lg">
      {/* Cabeçalho e seletor de passo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-md">
        <div className="flex items-center gap-space-sm min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary-container/30 text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">psychology</span>
          </div>
          <div className="min-w-0">
            <h1 className="font-headline-sm text-headline-sm text-on-surface">
              Modo Foco de IA
            </h1>
            <p className="font-body-sm text-body-sm text-outline truncate">
              {recommendationReason || 'Um único passo por vez, sem distrações, com +15% de XP.'}
            </p>
          </div>
        </div>

        <select
          aria-label="Selecionar passo para focar"
          value={activeStep.subtaskId}
          onChange={(e) => setSelectedSubtaskId(e.target.value)}
          className="rounded-xl bg-surface-container-lowest border border-outline-variant/40 px-space-md py-space-xs font-body-sm text-body-sm text-on-surface max-w-full sm:max-w-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          {pendingSteps.map((step) => (
            <option key={step.subtaskId} value={step.subtaskId}>
              [{step.taskDisplayCode}] {step.subtaskText}
            </option>
          ))}
        </select>
      </div>

      {/* Card Principal de Foco + Timer Pomodoro */}
      <div className="bg-surface-container-low border border-primary/30 rounded-3xl p-space-xl shadow-lg flex flex-col items-center text-center gap-space-lg">
        {/* Identificação da Tarefa e Passo */}
        <div className="flex flex-col items-center gap-space-xs max-w-xl">
          <div className="flex items-center justify-center gap-space-xs flex-wrap">
            <span className="font-code-sm text-code-sm px-space-xs py-space-xxs rounded bg-surface-container-highest text-outline">
              {activeStep.taskDisplayCode}
            </span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">
              {activeStep.taskTitle}
            </span>
            {activeStep.isQuickWin && (
              <span className="px-space-xs py-space-xxs rounded bg-primary-container/30 text-primary font-label-sm text-label-sm">
                ⚡ Vitória Rápida ({activeStep.estimatedMinutes}m)
              </span>
            )}
          </div>

          <h2 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mt-space-xs break-words">
            {activeStep.subtaskText}
          </h2>

          <div className="mt-space-xs inline-flex items-center gap-space-xs px-space-md py-space-xxs rounded-full bg-primary-container/25 text-primary font-code-sm text-code-sm">
            <span className="material-symbols-outlined text-[15px]">bolt</span>
            <span>
              +{activeStep.baseXp} XP + {activeStep.bonusXp} XP bônus (+15%) = +
              {activeStep.totalFocusXp} XP
            </span>
          </div>
        </div>

        {/* Alternador de Fase Foco / Descanso */}
        <div className="inline-flex items-center gap-space-xs p-1 rounded-xl bg-surface-container">
          <button
            type="button"
            onClick={() => pomodoro.switchPhase('focus')}
            className={`px-space-md py-space-xs rounded-lg font-label-md text-label-md transition-colors ${
              pomodoro.phase === 'focus'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Foco ({pomodoroMinutes}m)
          </button>
          <button
            type="button"
            onClick={() => pomodoro.switchPhase('break')}
            className={`px-space-md py-space-xs rounded-lg font-label-md text-label-md transition-colors ${
              pomodoro.phase === 'break'
                ? 'bg-secondary-container text-on-secondary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Descanso (5m)
          </button>
        </div>

        {/* Relógio Circular Pomodoro */}
        <div className="relative w-52 h-52 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-surface-variant"
            />
            <circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circleCircumference}
              strokeDashoffset={strokeOffset}
              className={pomodoro.phase === 'focus' ? 'text-primary' : 'text-secondary'}
              style={{ transition: 'stroke-dashoffset 0.4s ease' }}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span
              data-testid="pomodoro-display"
              className="font-display-xl text-display-xl text-on-surface tabular-nums"
            >
              {pomodoro.formattedTime}
            </span>
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-outline mt-1">
              {pomodoro.phase === 'focus' ? 'Sessão de Foco' : 'Pausa Curta'}
            </span>
          </div>
        </div>

        {/* Controles do Timer */}
        <div className="flex items-center justify-center gap-space-sm flex-wrap">
          {pomodoro.isRunning ? (
            <button
              type="button"
              onClick={pomodoro.pause}
              className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-md text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">pause</span>
              <span>Pausar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={pomodoro.start}
              className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary font-label-md text-label-md transition-all shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">play_arrow</span>
              <span>Iniciar Foco</span>
            </button>
          )}

          <button
            type="button"
            onClick={pomodoro.reset}
            aria-label="Reiniciar timer"
            className="flex items-center gap-1 px-space-md py-space-sm rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-label-md text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">replay</span>
            <span>Reiniciar</span>
          </button>

          <button
            type="button"
            onClick={pomodoro.skip}
            aria-label="Pular fase"
            className="flex items-center gap-1 px-space-md py-space-sm rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-label-md text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">skip_next</span>
            <span>Pular</span>
          </button>
        </div>

        {/* Ação Final de Conclusão com Bônus */}
        <div className="w-full pt-space-md border-t border-outline-variant/30 flex flex-col sm:flex-row items-center justify-between gap-space-sm">
          <span className="font-body-sm text-body-sm text-outline">
            Ciclos completos agora: <strong className="text-on-surface">{pomodoro.completedSessions}</strong>
          </span>

          <button
            type="button"
            disabled={submitting}
            onClick={handleCompleteInFocus}
            className="w-full sm:w-auto flex items-center justify-center gap-space-xs px-space-xl py-space-sm rounded-xl bg-primary text-on-primary font-label-md text-label-md hover:opacity-90 transition-opacity shadow-md disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]">check_circle</span>
            <span>
              {submitting
                ? 'Registrando...'
                : `Concluir Passo (+${activeStep.totalFocusXp} XP)`}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
