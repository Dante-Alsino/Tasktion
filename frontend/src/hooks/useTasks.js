import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../contexts/ToastContext';
import api, { getApiBaseUrl, getStoredToken } from '../services/api';

const DEFAULT_STATS = {
  level: 1,
  xp: 0,
  requiredXp: 150,
  streak: 0,
  record: 0,
  todayXP: 0,
  todayTasks: 0,
  totalTasksToDoToday: 0,
};

const INITIAL_FILTERS = {
  search: '',
  difficulty: '',
  tag: '',
  dueFilter: 'all', // 'all' | 'overdue' | 'today' | 'with_due'
};

export function adaptUserStats(raw) {
  if (!raw) {
    return DEFAULT_STATS;
  }
  return {
    level: raw.level ?? 1,
    xp: raw.xp ?? 0,
    requiredXp: raw.required_xp ?? 150,
    streak: raw.streak ?? 0,
    record: raw.record_streak ?? 0,
    todayXP: raw.today_xp ?? 0,
    todayTasks: raw.today_tasks ?? 0,
    totalTasksToDoToday: raw.total_tasks_to_do_today ?? 0,
  };
}

export function deriveParentStatus(subtasks, fallbackStatus = 'A Fazer') {
  if (!Array.isArray(subtasks) || subtasks.length === 0) {
    return fallbackStatus === 'Concluído' ? 'A Fazer' : fallbackStatus;
  }
  const allDone = subtasks.every((s) => Boolean(s.completed));
  if (allDone) {
    return 'Concluído';
  }
  const anyDone = subtasks.some((s) => Boolean(s.completed));
  return anyDone ? 'Em Andamento' : 'A Fazer';
}

export function classifyDueDate(dueDateIso, status, now = new Date()) {
  if (!dueDateIso || status === 'Concluído') {
    return 'normal';
  }
  const due = new Date(dueDateIso);
  if (Number.isNaN(due.getTime())) {
    return 'normal';
  }
  if (due.getTime() < now.getTime()) {
    return 'overdue';
  }
  const isSameDay =
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate();
  if (isSameDay) {
    return 'due_today';
  }
  return 'upcoming';
}

export default function useTasks({ initialUser = null, onLevelUp = null } = {}) {
  const toast = useToast();

  const [userStats, setUserStats] = useState(() => ({
    ...DEFAULT_STATS,
    level: initialUser?.level ?? 1,
    xp: initialUser?.xp ?? 0,
    requiredXp: initialUser?.required_xp ?? 150,
    streak: initialUser?.streak ?? 0,
    record: initialUser?.record_streak ?? 0,
  }));
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiClarification, setAiClarification] = useState(null);
  const [filters, setFilters] = useState(INITIAL_FILTERS);

  const [manualModalState, setManualModalState] = useState({
    isOpen: false,
    mode: 'create', // 'create' | 'edit'
    initialData: null,
    fallbackNotice: '',
  });

  // Mapa de exclusões pendentes (id -> { timer, task, index }) para suportar "Desfazer"
  const pendingDeletesRef = useRef(new Map());

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/user/stats'), api.get('/tasks')])
      .then(([statsData, tasksData]) => {
        if (!active) {
          return;
        }
        setUserStats(adaptUserStats(statsData));
        setTasks(Array.isArray(tasksData) ? tasksData : []);
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.detail || 'Não foi possível carregar suas tarefas.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [toast]);

  // Se o usuário recarregar/fechar a aba antes do timer de Desfazer expirar, efetiva o DELETE
  useEffect(() => {
    const flushPendingDeletes = () => {
      const pending = pendingDeletesRef.current;
      if (pending.size === 0) {
        return;
      }
      const token = getStoredToken();
      const baseUrl = getApiBaseUrl();
      for (const [taskId, entry] of pending.entries()) {
        clearTimeout(entry.timer);
        pending.delete(taskId);
        try {
          fetch(`${baseUrl}/tasks/${taskId}`, {
            method: 'DELETE',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            keepalive: true,
          });
        } catch {
          // Ignora erro em unload
        }
      }
    };

    window.addEventListener('pagehide', flushPendingDeletes);
    return () => {
      window.removeEventListener('pagehide', flushPendingDeletes);
    };
  }, []);

  const openManualModal = useCallback(
    ({ mode = 'create', initialData = null, fallbackNotice = '' } = {}) => {
      setManualModalState({
        isOpen: true,
        mode,
        initialData,
        fallbackNotice,
      });
    },
    []
  );

  const closeManualModal = useCallback(() => {
    setManualModalState((prev) => ({
      ...prev,
      isOpen: false,
      fallbackNotice: '',
    }));
  }, []);

  const createTaskWithAI = useCallback(
    async (taskText, clarificationContext = null, clarificationQuestions = []) => {
      setIsProcessing(true);
      try {
        const payload = { task_text: taskText };
        if (clarificationQuestions.length > 0) {
          payload.clarification_questions = clarificationQuestions;
        }
        if (clarificationContext && clarificationContext.length > 0) {
          payload.clarification_context = clarificationContext;
        }

        const data = await api.post('/ai/breakdown', payload);

        if (data.status === 'clarification_needed') {
          setAiClarification({
            objective: taskText,
            questions: data.questions || [],
          });
          return { status: 'clarification_needed' };
        }

        if (data.status === 'success' && data.task) {
          setTasks((prev) => [...prev, data.task]);
          setAiClarification(null);
          setUserStats((prev) => ({
            ...prev,
            totalTasksToDoToday: prev.totalTasksToDoToday + 1,
          }));
          toast.success('Plano estruturado com sucesso pela IA!');
          return { status: 'success', task: data.task };
        }
        return { status: 'unknown' };
      } catch (err) {
        const isAiUnavailable = err?.status === 503 || err?.code === 'AI_UNAVAILABLE';
        if (isAiUnavailable) {
          const detail =
            err?.detail || 'A Inteligência Artificial está indisponível no momento.';
          toast.warning(`${detail} Abrindo criação manual.`);
          openManualModal({
            mode: 'create',
            initialData: { title: taskText },
            fallbackNotice: detail,
          });
          return { status: 'fallback_manual' };
        }

        toast.error(err?.detail || 'Falha ao desmembrar objetivo com a IA.');
        return { status: 'error' };
      } finally {
        setIsProcessing(false);
      }
    },
    [openManualModal, toast]
  );

  const submitClarification = useCallback(
    async (answers) => {
      if (!aiClarification) {
        return;
      }
      const { objective, questions } = aiClarification;
      setAiClarification(null);
      await createTaskWithAI(objective, answers, questions);
    },
    [aiClarification, createTaskWithAI]
  );

  const cancelClarification = useCallback(() => {
    setAiClarification(null);
  }, []);

  const createManualTask = useCallback(
    async ({ title, description, difficulty, due_date, tags, subtasks = [] }) => {
      const created = await api.post('/tasks', {
        title,
        description: description || null,
        difficulty,
        due_date: due_date || null,
        tags,
        subtasks,
      });
      setTasks((prev) => [...prev, created]);
      setUserStats((prev) => ({
        ...prev,
        totalTasksToDoToday: prev.totalTasksToDoToday + 1,
      }));
      toast.success('Tarefa criada manualmente!');
      return created;
    },
    [toast]
  );

  const createTasksBatch = useCallback(
    async (cardsPayload) => {
      const createdList = await api.post('/tasks/batch', { tasks: cardsPayload });
      if (Array.isArray(createdList) && createdList.length > 0) {
        setTasks((prev) => [...prev, ...createdList]);
        setUserStats((prev) => ({
          ...prev,
          totalTasksToDoToday: prev.totalTasksToDoToday + createdList.length,
        }));
        toast.success(`${createdList.length} card(s) da semana adicionados ao Kanban!`);
      }
      return createdList;
    },
    [toast]
  );

  const updateTask = useCallback(
    async (taskId, patchPayload) => {
      const previousTasks = tasks;
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...patchPayload } : t))
      );

      try {
        const updated = await api.patch(`/tasks/${taskId}`, patchPayload);
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
        toast.success('Tarefa atualizada!');
        return updated;
      } catch (err) {
        setTasks(previousTasks);
        toast.error(err?.detail || 'Não foi possível salvar as alterações da tarefa.');
        throw err;
      }
    },
    [tasks, toast]
  );

  const toggleSubtask = useCallback(
    async (taskId, subtaskId) => {
      const targetTask = tasks.find((t) => t.id === taskId);
      const targetSub = targetTask?.subtasks?.find((s) => s.id === subtaskId);
      if (!targetTask || !targetSub) {
        return;
      }

      const previousTasks = tasks;
      const previousStats = userStats;
      const nextCompleted = !targetSub.completed;
      const deltaXp = nextCompleted ? targetSub.xp_reward : -targetSub.xp_reward;

      // Optimistic UI: atualiza checkbox, progresso, coluna pai e XP imediatamente
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) {
            return task;
          }
          const nextSubs = task.subtasks.map((sub) =>
            sub.id === subtaskId ? { ...sub, completed: nextCompleted } : sub
          );
          return {
            ...task,
            status: deriveParentStatus(nextSubs, task.status),
            earned_xp: Math.max(0, (task.earned_xp ?? 0) + deltaXp),
            subtasks: nextSubs,
          };
        })
      );

      setUserStats((prev) => ({
        ...prev,
        xp: Math.max(0, prev.xp + deltaXp),
        todayXP: Math.max(0, prev.todayXP + deltaXp),
      }));

      try {
        const result = await api.patch(`/subtasks/${subtaskId}`, {
          completed: nextCompleted,
        });

        setTasks((prev) =>
          prev.map((task) => {
            if (task.id !== taskId) {
              return task;
            }
            const nextSubs = task.subtasks.map((sub) =>
              sub.id === subtaskId ? result.subtask : sub
            );
            return {
              ...task,
              status: result.parent_task_status,
              earned_xp: nextSubs
                .filter((s) => s.completed)
                .reduce((acc, s) => acc + (s.xp_reward || 0), 0),
              subtasks: nextSubs,
            };
          })
        );

        if (result.user_stats) {
          setUserStats(adaptUserStats(result.user_stats));
        }

        if (result.leveled_up) {
          toast.success(`Level Up! Você alcançou o Nível ${result.new_level}!`);
          if (onLevelUp) {
            onLevelUp({
              newLevel: result.new_level,
              badges: result.newly_unlocked_badges || [],
            });
          }
        }
      } catch (err) {
        // Rollback completo em caso de erro da API
        setTasks(previousTasks);
        setUserStats(previousStats);
        toast.error(err?.detail || 'Erro ao atualizar passo. Alteração desfeita.');
      }
    },
    [onLevelUp, tasks, toast, userStats]
  );

  const addSubtask = useCallback(
    async (taskId, text, estimatedMinutes = null) => {
      try {
        const payload = { text };
        if (estimatedMinutes) {
          payload.estimated_minutes = Number(estimatedMinutes);
        }
        const created = await api.post(`/tasks/${taskId}/subtasks`, payload);
        setTasks((prev) =>
          prev.map((task) => {
            if (task.id !== taskId) {
              return task;
            }
            const nextSubs = [...(task.subtasks || []), created];
            return {
              ...task,
              status: created.parent_task_status || deriveParentStatus(nextSubs, task.status),
              total_xp: nextSubs.reduce((acc, s) => acc + (s.xp_reward || 0), 0),
              subtasks: nextSubs,
            };
          })
        );
        toast.success('Passo adicionado.');
      } catch (err) {
        toast.error(err?.detail || 'Erro ao adicionar passo manual.');
      }
    },
    [toast]
  );

  const editSubtask = useCallback(
    async (taskId, subtaskId, patchData) => {
      const previousTasks = tasks;
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) {
            return task;
          }
          return {
            ...task,
            subtasks: task.subtasks.map((sub) => {
              if (sub.id !== subtaskId) {
                return sub;
              }
              const nextEst =
                'estimated_minutes' in patchData
                  ? patchData.estimated_minutes
                  : sub.estimated_minutes;
              return {
                ...sub,
                ...patchData,
                is_quick_win: nextEst !== null && nextEst !== undefined && nextEst <= 5,
              };
            }),
          };
        })
      );

      try {
        const result = await api.patch(`/subtasks/${subtaskId}`, patchData);
        setTasks((prev) =>
          prev.map((task) => {
            if (task.id !== taskId) {
              return task;
            }
            return {
              ...task,
              status: result.parent_task_status,
              subtasks: task.subtasks.map((sub) =>
                sub.id === subtaskId ? result.subtask : sub
              ),
            };
          })
        );
      } catch (err) {
        setTasks(previousTasks);
        toast.error(err?.detail || 'Não foi possível editar o passo.');
      }
    },
    [tasks, toast]
  );

  const deleteSubtask = useCallback(
    async (taskId, subtaskId) => {
      const previousTasks = tasks;
      const previousStats = userStats;

      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) {
            return task;
          }
          const remaining = task.subtasks.filter((s) => s.id !== subtaskId);
          return {
            ...task,
            status: deriveParentStatus(remaining, 'A Fazer'),
            subtasks: remaining,
          };
        })
      );

      try {
        const result = await api.delete(`/subtasks/${subtaskId}`);
        setTasks((prev) =>
          prev.map((task) =>
            task.id === taskId ? { ...task, status: result.parent_task_status } : task
          )
        );
        if (result.user_stats) {
          setUserStats(adaptUserStats(result.user_stats));
        }
      } catch (err) {
        setTasks(previousTasks);
        setUserStats(previousStats);
        toast.error(err?.detail || 'Não foi possível remover o passo.');
      }
    },
    [tasks, toast, userStats]
  );

  const reorderSubtasks = useCallback(
    async (taskId, orderedSubtasks) => {
      const previousTasks = tasks;
      const normalizedSubs = orderedSubtasks.map((s, idx) => ({ ...s, position: idx }));

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, subtasks: normalizedSubs } : t))
      );

      try {
        const updatedTask = await api.post(`/tasks/${taskId}/subtasks/reorder`, {
          subtask_ids: normalizedSubs.map((s) => s.id),
        });
        setTasks((prev) => prev.map((t) => (t.id === taskId ? updatedTask : t)));
      } catch (err) {
        setTasks(previousTasks);
        toast.error(err?.detail || 'Não foi possível reordenar os passos.');
      }
    },
    [tasks, toast]
  );

  const reorderTasks = useCallback(
    async (nextTasksList, reorderItems) => {
      if (!reorderItems || reorderItems.length === 0) {
        return;
      }
      const previousTasks = tasks;
      setTasks(nextTasksList);

      try {
        const savedOrder = await api.post('/tasks/reorder', { items: reorderItems });
        if (Array.isArray(savedOrder)) {
          setTasks(savedOrder);
        }
      } catch (err) {
        setTasks(previousTasks);
        toast.error(err?.detail || 'Não foi possível salvar a nova ordem do quadro.');
      }
    },
    [tasks, toast]
  );

  const restructureTask = useCallback(
    async (taskId, feedback) => {
      setIsProcessing(true);
      try {
        const rebuilt = await api.post(`/tasks/${taskId}/rebuild`, {
          feedback,
          preserve_completed: true,
        });
        if (rebuilt?.task) {
          setTasks((prev) => prev.map((t) => (t.id === taskId ? rebuilt.task : t)));
          toast.success('Plano reestruturado mantendo seus passos concluídos!');
        }
      } catch (err) {
        toast.error(err?.detail || 'Falha ao reestruturar tarefa com a IA.');
      } finally {
        setIsProcessing(false);
      }
    },
    [toast]
  );

  const deleteTask = useCallback(
    (taskId) => {
      const index = tasks.findIndex((t) => t.id === taskId);
      if (index === -1) {
        return;
      }
      const removedTask = tasks[index];
      const countsAsActiveToday = removedTask.status !== 'Concluído';

      // Remove imediatamente da interface e sincroniza contador da barra de gamificação
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (countsAsActiveToday) {
        setUserStats((prev) => ({
          ...prev,
          totalTasksToDoToday: Math.max(0, prev.totalTasksToDoToday - 1),
        }));
      }

      let isRestored = false;
      const restoreRemovedTask = () => {
        if (isRestored) {
          return;
        }
        isRestored = true;
        setTasks((prev) => {
          if (prev.some((t) => t.id === taskId)) {
            return prev;
          }
          const copy = [...prev];
          copy.splice(Math.min(index, copy.length), 0, removedTask);
          return copy;
        });
        if (countsAsActiveToday) {
          setUserStats((prev) => ({
            ...prev,
            totalTasksToDoToday: prev.totalTasksToDoToday + 1,
          }));
        }
      };

      const commitDelete = async () => {
        pendingDeletesRef.current.delete(taskId);
        try {
          await api.delete(`/tasks/${taskId}`);
        } catch (err) {
          restoreRemovedTask();
          toast.error(err?.detail || 'Não foi possível excluir a tarefa no servidor.');
        }
      };

      const timer = setTimeout(commitDelete, 5000);
      pendingDeletesRef.current.set(taskId, { timer, task: removedTask, index });

      toast.info(`Tarefa "${removedTask.title}" removida.`, {
        duration: 5000,
        actionLabel: 'Desfazer',
        onAction: () => {
          const entry = pendingDeletesRef.current.get(taskId);
          if (entry) {
            clearTimeout(entry.timer);
            pendingDeletesRef.current.delete(taskId);
          }
          restoreRemovedTask();
          toast.success('Tarefa restaurada!');
        },
      });
    },
    [tasks, toast]
  );

  const applyFocusCompletion = useCallback(
    (taskId, subtaskId, result) => {
      if (!result) {
        return;
      }
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) {
            return task;
          }
          const nextSubs = (task.subtasks || []).map((sub) =>
            sub.id === subtaskId ? result.subtask : sub
          );
          return {
            ...task,
            status: result.parent_task_status,
            earned_xp: nextSubs
              .filter((s) => s.completed)
              .reduce((acc, s) => acc + (s.xp_reward || 0), 0),
            subtasks: nextSubs,
          };
        })
      );

      if (result.user_stats) {
        setUserStats(adaptUserStats(result.user_stats));
      }

      if (result.leveled_up && onLevelUp) {
        onLevelUp({
          newLevel: result.new_level,
          badges: result.newly_unlocked_badges || [],
        });
      }
    },
    [onLevelUp]
  );

  const availableTags = useMemo(() => {
    const tagSet = new Map();
    for (const task of tasks) {
      for (const rawTag of task.tags || []) {
        const clean = String(rawTag).trim();
        if (clean && !tagSet.has(clean.toLowerCase())) {
          tagSet.set(clean.toLowerCase(), clean);
        }
      }
    }
    return Array.from(tagSet.values());
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const needle = filters.search.trim().toLowerCase();
    const tagNeedle = filters.tag.trim().toLowerCase();
    const now = new Date();

    return tasks.filter((task) => {
      if (filters.difficulty && task.difficulty !== filters.difficulty) {
        return false;
      }

      if (tagNeedle) {
        const hasTag = (task.tags || []).some(
          (t) => String(t).trim().toLowerCase() === tagNeedle
        );
        if (!hasTag) {
          return false;
        }
      }

      if (filters.dueFilter !== 'all') {
        const dueState = classifyDueDate(task.due_date, task.status, now);
        if (filters.dueFilter === 'overdue' && dueState !== 'overdue') {
          return false;
        }
        if (filters.dueFilter === 'today' && dueState !== 'due_today') {
          return false;
        }
        if (filters.dueFilter === 'with_due' && !task.due_date) {
          return false;
        }
      }

      if (needle) {
        const inTitle = (task.title || '').toLowerCase().includes(needle);
        const inDesc = (task.description || '').toLowerCase().includes(needle);
        const inCode = (task.display_code || '').toLowerCase().includes(needle);
        const inSubtasks = (task.subtasks || []).some((s) =>
          (s.text || '').toLowerCase().includes(needle)
        );
        if (!inTitle && !inDesc && !inCode && !inSubtasks) {
          return false;
        }
      }

      return true;
    });
  }, [filters, tasks]);

  const resetFilters = useCallback(() => {
    setFilters(INITIAL_FILTERS);
  }, []);

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.difficulty ||
      filters.tag ||
      filters.dueFilter !== 'all'
  );

  return {
    tasks,
    filteredTasks,
    availableTags,
    filters,
    setFilters,
    resetFilters,
    hasActiveFilters,
    userStats,
    setUserStats,
    loading,
    isProcessing,
    aiClarification,
    submitClarification,
    cancelClarification,
    createTaskWithAI,
    createManualTask,
    createTasksBatch,
    updateTask,
    toggleSubtask,
    addSubtask,
    editSubtask,
    deleteSubtask,
    reorderSubtasks,
    reorderTasks,
    restructureTask,
    deleteTask,
    applyFocusCompletion,
    manualModalState,
    openManualModal,
    closeManualModal,
  };
}
