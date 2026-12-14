import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import AIFeedbackCard from './components/ai/AIFeedbackCard';
import ExpandedTaskCard from './components/cards/ExpandedTaskCard';
import GamificationBar from './components/layout/GamificationBar';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import api from './services/api';
import AuthView from './views/AuthView';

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

function adaptStats(raw) {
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

function ComingSoon({ title, icon, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center h-full">
      <div className="w-20 h-20 rounded-3xl bg-surface-container flex items-center justify-center text-primary mb-space-lg shadow-sm">
        <span className="material-symbols-outlined text-[42px]">{icon}</span>
      </div>
      <h2 className="font-display-sm text-display-sm text-on-surface mb-space-md">{title}</h2>
      <p className="font-body-lg text-body-lg text-outline max-w-md">{description}</p>
      <div className="mt-space-lg px-space-md py-space-xs rounded-full bg-surface-container-highest text-on-surface-variant font-label-md text-label-md">
        Em Desenvolvimento
      </div>
    </div>
  );
}

function AuthenticatedWorkspace() {
  const { user, logout } = useAuth();
  const toast = useToast();

  const [userStats, setUserStats] = useState(() => ({
    ...DEFAULT_STATS,
    level: user?.level ?? 1,
    xp: user?.xp ?? 0,
    requiredXp: user?.required_xp ?? 150,
    streak: user?.streak ?? 0,
    record: user?.record_streak ?? 0,
  }));
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [aiClarification, setAiClarification] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/user/stats'), api.get('/tasks')])
      .then(([statsData, tasksData]) => {
        if (!active) {
          return;
        }
        setUserStats(adaptStats(statsData));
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

  const handleAddTask = async (
    taskText,
    clarificationContext = null,
    clarificationQuestions = []
  ) => {
    setIsProcessing(true);
    try {
      const payload = {
        task_text: taskText,
      };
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
      } else if (data.status === 'success' && data.task) {
        setTasks((prev) => [...prev, data.task]);
        setAiClarification(null);
        setUserStats((prev) => ({
          ...prev,
          totalTasksToDoToday: prev.totalTasksToDoToday + 1,
        }));
        toast.success('Plano estruturado com sucesso pela IA!');
      }
    } catch (err) {
      toast.error(err?.detail || 'Falha ao desmembrar objetivo com a IA.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClarificationSubmit = async (answers) => {
    if (!aiClarification) {
      return;
    }
    const { objective, questions } = aiClarification;
    setAiClarification(null);
    await handleAddTask(objective, answers, questions);
  };

  const handleToggleSubtask = async (taskId, subtaskId) => {
    const targetTask = tasks.find((t) => t.id === taskId);
    const targetSub = targetTask?.subtasks?.find((s) => s.id === subtaskId);
    if (!targetTask || !targetSub) {
      return;
    }

    try {
      const result = await api.patch(`/subtasks/${subtaskId}`, {
        completed: !targetSub.completed,
      });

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

      if (result.user_stats) {
        setUserStats(adaptStats(result.user_stats));
      }
      if (result.leveled_up) {
        toast.success(`Parabéns! Você subiu para o Nível ${result.new_level}!`);
      }
    } catch (err) {
      toast.error(err?.detail || 'Erro ao atualizar passo.');
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      toast.info('Tarefa removida.');
    } catch (err) {
      toast.error(err?.detail || 'Erro ao excluir tarefa.');
    }
  };

  const handleAddSubtask = async (taskId, text) => {
    try {
      const created = await api.post(`/tasks/${taskId}/subtasks`, { text });
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) {
            return task;
          }
          return {
            ...task,
            status: created.parent_task_status || task.status,
            subtasks: [...(task.subtasks || []), created],
          };
        })
      );
      toast.success('Passo adicionado.');
    } catch (err) {
      toast.error(err?.detail || 'Erro ao adicionar passo manual.');
    }
  };

  const handleRestructureTask = async (taskId, feedback) => {
    setIsProcessing(true);
    try {
      const rebuilt = await api.post(`/tasks/${taskId}/rebuild`, {
        feedback,
        preserve_completed: true,
      });
      if (rebuilt?.task) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? rebuilt.task : t)));
        toast.success('Plano reestruturado com sucesso!');
      }
    } catch (err) {
      toast.error(err?.detail || 'Falha ao reestruturar tarefa com a IA.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLogout = () => {
    setIsMobileMenuOpen(false);
    logout();
  };

  const activeTasksCount = tasks.filter((t) => t.status !== 'Concluído').length;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-on-surface">
        Carregando seu workspace...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-surface overflow-x-hidden">
      <Sidebar
        userStats={userStats}
        user={user}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onLogout={handleLogout}
      />

      <div className="lg:pl-sidebar-width">
        <Header
          userStats={userStats}
          user={user}
          activeTasksCount={activeTasksCount}
          onAddTask={(text) => handleAddTask(text)}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
          onLogout={handleLogout}
        />

        <main className="relative pt-[152px] md:pt-[112px] w-full px-gutter-mobile lg:px-gutter-desktop pb-space-2xl min-h-screen bg-background">
          <div className="flex flex-col w-full">
            <div className="relative w-full">
              <div className="absolute -top-40 right-1/4 w-96 h-96 bg-primary-container/10 rounded-full blur-3xl pointer-events-none -z-10" />

              <GamificationBar userStats={userStats} />

              {isProcessing && (
                <div className="w-full flex items-center justify-center p-space-xl bg-surface-container-low rounded-2xl mb-space-lg shadow-sm border border-primary/20">
                  <div className="flex items-center gap-space-md text-primary">
                    <span className="material-symbols-outlined text-[24px] animate-spin">
                      autorenew
                    </span>
                    <span className="font-headline-sm">
                      A Inteligência Artificial está arquitetando seu plano...
                    </span>
                  </div>
                </div>
              )}

              {aiClarification && !isProcessing && (
                <AIFeedbackCard
                  data={aiClarification}
                  onSubmit={handleClarificationSubmit}
                  onCancel={() => setAiClarification(null)}
                />
              )}

              <Routes>
                <Route
                  path="/"
                  element={
                    tasks.length === 0 && !aiClarification && !isProcessing ? (
                      <div className="flex flex-col items-center justify-center py-20 text-center">
                        <div className="w-20 h-20 rounded-full bg-surface-container-high flex items-center justify-center text-outline mb-space-lg">
                          <span className="material-symbols-outlined text-[40px]">
                            check_circle
                          </span>
                        </div>
                        <h2 className="font-display-xl-mobile text-display-xl-mobile text-on-surface mb-space-md">
                          Sua mesa está limpa.
                        </h2>
                        <p className="font-body-lg text-body-lg text-outline max-w-md">
                          Use a barra acima para definir seu próximo objetivo e deixe a IA
                          desmembrá-lo em passos acionáveis.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg">
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center justify-between mb-space-md px-space-xs">
                            <span className="font-headline-sm text-headline-sm text-on-surface">
                              A Fazer
                            </span>
                            <span className="px-space-xs py-space-xxs rounded-full bg-surface-container text-outline font-code-sm text-code-sm">
                              {tasks.filter((t) => t.status === 'A Fazer').length}
                            </span>
                          </div>
                          <div>
                            {tasks
                              .filter((t) => t.status === 'A Fazer')
                              .map((task) => (
                                <ExpandedTaskCard
                                  key={task.id}
                                  task={task}
                                  onToggleSubtask={handleToggleSubtask}
                                  onDeleteTask={handleDeleteTask}
                                  onAddSubtask={handleAddSubtask}
                                  onRestructureTask={handleRestructureTask}
                                />
                              ))}
                          </div>
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center justify-between mb-space-md px-space-xs">
                            <span className="font-headline-sm text-headline-sm text-primary flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                              Em Andamento
                            </span>
                            <span className="px-space-xs py-space-xxs rounded-full bg-primary-container/30 text-primary font-code-sm text-code-sm">
                              {tasks.filter((t) => t.status === 'Em Andamento').length}
                            </span>
                          </div>
                          <div>
                            {tasks
                              .filter((t) => t.status === 'Em Andamento')
                              .map((task) => (
                                <ExpandedTaskCard
                                  key={task.id}
                                  task={task}
                                  onToggleSubtask={handleToggleSubtask}
                                  onDeleteTask={handleDeleteTask}
                                  onAddSubtask={handleAddSubtask}
                                  onRestructureTask={handleRestructureTask}
                                />
                              ))}
                          </div>
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center justify-between mb-space-md px-space-xs opacity-75">
                            <span className="font-headline-sm text-headline-sm text-on-surface-variant flex items-center gap-2">
                              <span className="material-symbols-outlined text-[18px]">
                                done_all
                              </span>
                              Concluído
                            </span>
                            <span className="px-space-xs py-space-xxs rounded-full bg-surface-container text-on-surface-variant font-code-sm text-code-sm">
                              {tasks.filter((t) => t.status === 'Concluído').length}
                            </span>
                          </div>
                          <div className="opacity-85">
                            {tasks
                              .filter((t) => t.status === 'Concluído')
                              .map((task) => (
                                <ExpandedTaskCard
                                  key={task.id}
                                  task={task}
                                  onToggleSubtask={handleToggleSubtask}
                                  onDeleteTask={handleDeleteTask}
                                  onAddSubtask={handleAddSubtask}
                                  onRestructureTask={handleRestructureTask}
                                />
                              ))}
                          </div>
                        </div>
                      </div>
                    )
                  }
                />

                <Route
                  path="/foco"
                  element={
                    <ComingSoon
                      title="Modo Foco IA"
                      icon="psychology"
                      description="Em breve a IA vai destacar o passo mais estratégico do seu dia com timer Pomodoro integrado e bônus de XP."
                    />
                  }
                />

                <Route
                  path="/progresso"
                  element={
                    <ComingSoon
                      title="Progresso & XP"
                      icon="insights"
                      description="Gráficos de produtividade, histórico diário de XP, ofensivas e galeria completa de conquistas."
                    />
                  }
                />

                <Route
                  path="/configuracoes"
                  element={
                    <ComingSoon
                      title="Configurações do Workspace"
                      icon="settings"
                      description="Configure seu provedor de IA (Groq, OpenAI, Gemini, OpenRouter ou Ollama), estilo de desmembramento e metas diárias."
                    />
                  }
                />
              </Routes>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function AppGate() {
  const { isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-on-surface">
        Validando sua sessão...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthView />;
  }

  return <AuthenticatedWorkspace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AppGate />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
