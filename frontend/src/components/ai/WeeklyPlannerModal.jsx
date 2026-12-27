import { useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import api from '../../services/api';

function toDateInputValue(isoString) {
  if (!isoString) {
    return '';
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function fromDateInputValue(dateStr) {
  if (!dateStr) {
    return null;
  }
  const localEnd = new Date(`${dateStr}T23:59:00`);
  if (Number.isNaN(localEnd.getTime())) {
    return null;
  }
  return localEnd.toISOString();
}

function hydrateDraftCards(rawCards) {
  return (rawCards || []).map((card, idx) => ({
    draftId: `draft-${idx}-${Date.now()}`,
    title: card.suggested_title || '',
    description: card.summary_description || '',
    difficulty: card.difficulty || 'Médio',
    dueDateStr: toDateInputValue(card.due_date),
    tagsText: Array.isArray(card.suggested_tags) ? card.suggested_tags.join(', ') : '',
    subtasks: (card.subtasks || []).map((sub, sIdx) => ({
      draftSubId: `sub-${idx}-${sIdx}-${Date.now()}`,
      text: sub.text || '',
      xp_reward: sub.xp_reward ?? 15,
      estimated_minutes: sub.estimated_minutes ?? null,
    })),
  }));
}

export default function WeeklyPlannerModal({
  activeTasksCount = 0,
  onClose,
  onConfirmBatch,
}) {
  const toast = useToast();

  const [step, setStep] = useState('input'); // 'input' | 'clarify' | 'preview'
  const [weeklyGoal, setWeeklyGoal] = useState('');
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [weekSummary, setWeekSummary] = useState('');
  const [draftCards, setDraftCards] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const requestWeeklyPlan = async (clarificationQuestions = [], clarificationAnswers = []) => {
    const cleanedGoal = weeklyGoal.trim();
    if (cleanedGoal.length < 5) {
      setErrorMsg('Descreva seus objetivos da semana com pelo menos 5 caracteres.');
      return;
    }

    setIsGenerating(true);
    setErrorMsg('');
    try {
      const payload = { weekly_goal: cleanedGoal };
      if (clarificationQuestions.length > 0) {
        payload.clarification_questions = clarificationQuestions;
      }
      if (clarificationAnswers.length > 0) {
        payload.clarification_context = clarificationAnswers;
      }

      const data = await api.post('/ai/weekly-plan', payload);
      if (data.status === 'clarification_needed') {
        const nextQuestions = data.questions || [];
        setQuestions(nextQuestions);
        setAnswers(nextQuestions.map(() => ''));
        setStep('clarify');
        return;
      }

      if (data.status === 'success' && Array.isArray(data.cards)) {
        setWeekSummary(data.week_summary || '');
        setDraftCards(hydrateDraftCards(data.cards));
        setStep('preview');
      }
    } catch (err) {
      const detail =
        err?.detail || 'Não foi possível gerar o cronograma semanal com a IA agora.';
      setErrorMsg(detail);
      toast.error(detail);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmitGoal = async (e) => {
    e.preventDefault();
    await requestWeeklyPlan();
  };

  const handleSubmitClarification = async (e) => {
    e.preventDefault();
    const cleanedAnswers = answers.map((a) => String(a || '').trim());
    await requestWeeklyPlan(questions, cleanedAnswers);
  };

  const updateCardField = (draftId, field, value) => {
    setDraftCards((prev) =>
      prev.map((card) => (card.draftId === draftId ? { ...card, [field]: value } : card))
    );
  };

  const removeCard = (draftId) => {
    setDraftCards((prev) => prev.filter((card) => card.draftId !== draftId));
  };

  const updateSubtaskText = (draftId, draftSubId, nextText) => {
    setDraftCards((prev) =>
      prev.map((card) => {
        if (card.draftId !== draftId) {
          return card;
        }
        return {
          ...card,
          subtasks: card.subtasks.map((s) =>
            s.draftSubId === draftSubId ? { ...s, text: nextText } : s
          ),
        };
      })
    );
  };

  const removeSubtask = (draftId, draftSubId) => {
    setDraftCards((prev) =>
      prev.map((card) => {
        if (card.draftId !== draftId) {
          return card;
        }
        return {
          ...card,
          subtasks: card.subtasks.filter((s) => s.draftSubId !== draftSubId),
        };
      })
    );
  };

  const handleConfirmSave = async () => {
    if (draftCards.length === 0) {
      setErrorMsg('Mantenha pelo menos 1 card para adicionar ao Kanban.');
      return;
    }

    const sanitizedPayload = [];
    for (const card of draftCards) {
      const cleanTitle = card.title.trim();
      if (!cleanTitle) {
        setErrorMsg('Todos os cards precisam ter um título preenchido.');
        return;
      }
      const cleanTags = card.tagsText
        .split(',')
        .map((t) => t.trim().replace(/^#/, '').trim())
        .filter(Boolean);

      const cleanSubtasks = card.subtasks
        .map((s) => ({
          text: s.text.trim(),
          xp_reward: Number(s.xp_reward) || 15,
          estimated_minutes: s.estimated_minutes ? Number(s.estimated_minutes) : null,
        }))
        .filter((s) => s.text.length > 0);

      sanitizedPayload.push({
        title: cleanTitle,
        description: card.description.trim() || null,
        difficulty: card.difficulty || 'Médio',
        due_date: fromDateInputValue(card.dueDateStr),
        tags: cleanTags,
        subtasks: cleanSubtasks,
      });
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      await onConfirmBatch(sanitizedPayload);
      onClose();
    } catch (err) {
      const detail = err?.detail || 'Não foi possível salvar os cards da semana.';
      setErrorMsg(detail);
      toast.error(detail);
    } finally {
      setIsSaving(false);
    }
  };

  const totalPredictedXp = draftCards.reduce(
    (sum, card) =>
      sum + card.subtasks.reduce((subSum, s) => subSum + (Number(s.xp_reward) || 0), 0),
    0
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-planner-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-mobile bg-black/65 backdrop-blur-sm"
    >
      <div className="w-full max-w-3xl rounded-2xl bg-surface-container-low border border-outline-variant/40 p-space-lg sm:p-space-xl shadow-2xl max-h-[92vh] overflow-y-auto flex flex-col gap-space-base">
        {/* Header */}
        <div className="flex items-start justify-between gap-space-sm">
          <div>
            <div className="flex items-center gap-space-xs">
              <div className="w-7 h-7 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">calendar_month</span>
              </div>
              <h2
                id="weekly-planner-modal-title"
                className="font-headline-md text-headline-md text-on-surface"
              >
                Cronogramar a Semana com IA
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-1">
              Descreva tudo o que você deseja conquistar nesta semana. A IA vai dividir em 2 a 7
              cards organizados (com subtarefas) para você revisar antes de enviar ao Kanban.
            </p>
          </div>

          <button
            type="button"
            aria-label="Fechar planejador semanal"
            onClick={onClose}
            className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-error-container text-on-error-container p-space-sm font-body-sm text-body-sm"
          >
            {errorMsg}
          </div>
        )}

        {/* Etapa 1: Input do Objetivo Semanal */}
        {step === 'input' && (
          <form onSubmit={handleSubmitGoal} className="flex flex-col gap-space-base">
            <div className="rounded-xl bg-surface-container p-space-sm border border-outline-variant/30 flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-primary text-[18px] shrink-0">
                info
              </span>
              <span>
                A IA lerá suas <strong>{activeTasksCount}</strong> tarefa(s) já abertas no Kanban
                para evitar duplicidade. Prazos (<code>due_date</code>) só serão definidos se você
                mencionar dias ou datas no texto.
              </span>
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="weekly-goal-textarea"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Objetivos da Semana
              </label>
              <textarea
                id="weekly-goal-textarea"
                rows={5}
                required
                value={weeklyGoal}
                onChange={(e) => setWeeklyGoal(e.target.value)}
                placeholder="Ex.: Esta semana preciso terminar a API de pagamentos até quarta, estudar redes para a prova de sexta, organizar meus documentos financeiros e treinar 3 vezes..."
                className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div className="flex items-center justify-end gap-space-sm pt-space-xs">
              <button
                type="button"
                onClick={onClose}
                className="px-space-md py-space-sm rounded-xl text-outline hover:text-on-surface font-body-md text-body-md"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isGenerating || weeklyGoal.trim().length < 5}
                className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    isGenerating ? 'animate-spin' : ''
                  }`}
                >
                  {isGenerating ? 'autorenew' : 'auto_awesome'}
                </span>
                <span>
                  {isGenerating ? 'Arquitetando sua semana...' : 'Gerar Cronograma da Semana'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Etapa 2: Clarificação da Semana */}
        {step === 'clarify' && (
          <form onSubmit={handleSubmitClarification} className="flex flex-col gap-space-md">
            <p className="font-body-md text-body-md text-on-surface">
              Seu plano semanal ficou amplo demais. Responda rapidamente para a IA separar os cards
              com precisão:
            </p>

            {questions.map((question, idx) => (
              <div key={question} className="flex flex-col gap-space-xxs">
                <label
                  htmlFor={`weekly-clarify-${idx}`}
                  className="font-label-sm text-label-sm text-on-surface-variant"
                >
                  {question}
                </label>
                <input
                  id={`weekly-clarify-${idx}`}
                  type="text"
                  required
                  value={answers[idx] || ''}
                  onChange={(e) => {
                    const next = [...answers];
                    next[idx] = e.target.value;
                    setAnswers(next);
                  }}
                  placeholder="Sua resposta..."
                  className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>
            ))}

            <div className="flex items-center justify-between pt-space-xs">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="px-space-md py-space-sm rounded-xl text-outline hover:text-on-surface font-body-sm text-body-sm"
              >
                Voltar ao texto
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="flex items-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
              >
                <span>{isGenerating ? 'Montando cards...' : 'Confirmar e Gerar Cards'}</span>
                <span className="material-symbols-outlined text-[18px]">send</span>
              </button>
            </div>
          </form>
        )}

        {/* Etapa 3: Pré-visualização Editável dos Cards */}
        {step === 'preview' && (
          <div data-testid="weekly-preview-list" className="flex flex-col gap-space-base">
            <div className="rounded-xl bg-primary-container/20 border border-primary/30 p-space-md flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
              <div className="min-w-0">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-primary">
                  Pré-visualização do Cronograma
                </span>
                {weekSummary && (
                  <p className="font-body-sm text-body-sm text-on-surface mt-0.5">{weekSummary}</p>
                )}
              </div>
              <div className="flex items-center gap-space-xs shrink-0">
                <span className="px-space-sm py-1 rounded-lg bg-surface-container-lowest text-on-surface font-code-sm text-code-sm">
                  {draftCards.length} card(s)
                </span>
                <span className="px-space-sm py-1 rounded-lg bg-primary-container/30 text-primary font-code-sm text-code-sm">
                  +{totalPredictedXp} XP
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-space-md">
              {draftCards.map((card, index) => (
                <div
                  key={card.draftId}
                  data-testid={`weekly-draft-card-${index}`}
                  className="rounded-2xl bg-surface-container border border-outline-variant/40 p-space-md flex flex-col gap-space-sm"
                >
                  <div className="flex items-center justify-between gap-space-xs">
                    <span className="font-code-sm text-code-sm text-primary">
                      CARD {index + 1}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remover card ${index + 1}`}
                      onClick={() => removeCard(card.draftId)}
                      className="inline-flex items-center gap-1 px-space-xs py-0.5 rounded-lg text-outline hover:text-error hover:bg-surface-container-high font-label-sm text-label-sm transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                      <span>Remover card</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
                    <div className="sm:col-span-2 flex flex-col gap-0.5">
                      <label
                        htmlFor={`draft-title-${card.draftId}`}
                        className="font-label-sm text-label-sm text-outline"
                      >
                        Título do Card {index + 1}
                      </label>
                      <input
                        id={`draft-title-${card.draftId}`}
                        type="text"
                        value={card.title}
                        onChange={(e) => updateCardField(card.draftId, 'title', e.target.value)}
                        className="w-full rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-space-sm py-1.5 font-body-md text-body-md text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <label
                        htmlFor={`draft-diff-${card.draftId}`}
                        className="font-label-sm text-label-sm text-outline"
                      >
                        Dificuldade
                      </label>
                      <select
                        id={`draft-diff-${card.draftId}`}
                        value={card.difficulty}
                        onChange={(e) =>
                          updateCardField(card.draftId, 'difficulty', e.target.value)
                        }
                        className="rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-space-sm py-1.5 font-body-sm text-body-sm text-on-surface"
                      >
                        <option value="Fácil">Fácil</option>
                        <option value="Médio">Médio</option>
                        <option value="Demorado">Demorado</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <label
                        htmlFor={`draft-due-${card.draftId}`}
                        className="font-label-sm text-label-sm text-outline"
                      >
                        Prazo (opcional)
                      </label>
                      <input
                        id={`draft-due-${card.draftId}`}
                        type="date"
                        value={card.dueDateStr}
                        onChange={(e) =>
                          updateCardField(card.draftId, 'dueDateStr', e.target.value)
                        }
                        className="rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-space-sm py-1.5 font-body-sm text-body-sm text-on-surface"
                      />
                    </div>
                  </div>

                  {/* Subtarefas do card */}
                  <div className="flex flex-col gap-1.5 pt-1">
                    <span className="font-label-sm text-label-sm text-outline">
                      Subtarefas ({card.subtasks.length})
                    </span>
                    {card.subtasks.map((sub, sIdx) => (
                      <div key={sub.draftSubId} className="flex items-center gap-space-xs">
                        <input
                          type="text"
                          aria-label={`Passo ${sIdx + 1} do Card ${index + 1}`}
                          value={sub.text}
                          onChange={(e) =>
                            updateSubtaskText(card.draftId, sub.draftSubId, e.target.value)
                          }
                          className="flex-1 rounded-lg bg-surface-container-lowest border border-outline-variant/40 px-space-sm py-1 font-body-sm text-body-sm text-on-surface"
                        />
                        <span className="font-code-sm text-code-sm text-primary shrink-0">
                          +{sub.xp_reward} XP
                        </span>
                        {card.subtasks.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remover passo ${sIdx + 1} do Card ${index + 1}`}
                            onClick={() => removeSubtask(card.draftId, sub.draftSubId)}
                            className="p-1 text-outline hover:text-error"
                          >
                            <span className="material-symbols-outlined text-[16px]">close</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm pt-space-sm border-t border-outline-variant/30">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="px-space-md py-space-sm rounded-xl text-outline hover:text-on-surface font-body-sm text-body-sm"
              >
                Refazer Pedido
              </button>

              <button
                type="button"
                disabled={isSaving || draftCards.length === 0}
                onClick={handleConfirmSave}
                className="flex items-center justify-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">playlist_add_check</span>
                <span>
                  {isSaving
                    ? 'Salvando no Kanban...'
                    : `Adicionar ${draftCards.length} Card(s) ao Kanban`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
