import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import AIFeedbackCard from './components/ai/AIFeedbackCard';
import WeeklyPlannerModal from './components/ai/WeeklyPlannerModal';
import ManualTaskModal from './components/kanban/ManualTaskModal';
import GamificationBar from './components/layout/GamificationBar';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import LevelUpCelebration from './components/ui/LevelUpCelebration';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import useTasks from './hooks/useTasks';
import api from './services/api';
import AdminDiagnosticsView from './views/AdminDiagnosticsView';
import AnalyticsView from './views/AnalyticsView';
import AuthView from './views/AuthView';
import FocusView from './views/FocusView';
import KanbanView from './views/KanbanView';
import SettingsView from './views/SettingsView';

function AuthenticatedWorkspace() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isWeeklyPlannerOpen, setIsWeeklyPlannerOpen] = useState(false);
  const [pomodoroMinutes, setPomodoroMinutes] = useState(25);
  const [levelUpState, setLevelUpState] = useState(null);

  const handleLevelUp = useCallback((payload) => {
    if (!payload) {
      return;
    }
    const newLevel = typeof payload === 'number' ? payload : payload.newLevel;
    const badges = typeof payload === 'object' && Array.isArray(payload.badges) ? payload.badges : [];
    setLevelUpState({ newLevel, badges });
  }, []);

  const {
    tasks,
    filteredTasks,
    availableTags,
    filters,
    setFilters,
    resetFilters,
    hasActiveFilters,
    userStats,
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
  } = useTasks({ initialUser: user, onLevelUp: handleLevelUp });

  useEffect(() => {
    let active = true;
    api
      .get('/user/settings')
      .then((settings) => {
        if (active && settings?.pomodoro_minutes) {
          setPomodoroMinutes(settings.pomodoro_minutes);
        }
      })
      .catch(() => {
        // Mantém 25 minutos padrão caso settings não esteja disponível
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    setIsMobileMenuOpen(false);
    logout();
  };

  const handleStartFocus = (task) => {
    const firstPending = (task?.subtasks || []).find((s) => !s.completed);
    navigate('/foco', {
      state: firstPending ? { subtaskId: firstPending.id } : null,
    });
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
          onAddTask={(text) => {
            navigate('/');
            createTaskWithAI(text);
          }}
          onOpenManualModal={openManualModal}
          onOpenWeeklyPlanner={() => setIsWeeklyPlannerOpen(true)}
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
                  onSubmit={submitClarification}
                  onCancel={cancelClarification}
                />
              )}

              <Routes>
                <Route
                  path="/"
                  element={
                    <KanbanView
                      tasks={tasks}
                      filteredTasks={filteredTasks}
                      availableTags={availableTags}
                      filters={filters}
                      onChangeFilters={setFilters}
                      onResetFilters={resetFilters}
                      hasActiveFilters={hasActiveFilters}
                      aiClarification={aiClarification}
                      isProcessing={isProcessing}
                      onToggleSubtask={toggleSubtask}
                      onAddSubtask={addSubtask}
                      onEditSubtask={editSubtask}
                      onDeleteSubtask={deleteSubtask}
                      onReorderSubtasks={reorderSubtasks}
                      onReorderTasks={reorderTasks}
                      onEditTask={(taskToEdit) =>
                        openManualModal({ mode: 'edit', initialData: taskToEdit })
                      }
                      onDeleteTask={deleteTask}
                      onRestructureTask={restructureTask}
                      onStartFocus={handleStartFocus}
                      onOpenNewManualTask={() => openManualModal({ mode: 'create' })}
                    />
                  }
                />

                <Route
                  path="/foco"
                  element={
                    <FocusView
                      tasks={tasks}
                      pomodoroMinutes={pomodoroMinutes}
                      onFocusCompleted={applyFocusCompletion}
                    />
                  }
                />

                <Route path="/progresso" element={<AnalyticsView />} />

                <Route
                  path="/configuracoes"
                  element={
                    <SettingsView
                      onSettingsSaved={(saved) => {
                        if (saved?.pomodoro_minutes) {
                          setPomodoroMinutes(saved.pomodoro_minutes);
                        }
                      }}
                    />
                  }
                />

                <Route
                  path="/admin/diagnostico"
                  element={
                    user?.is_admin ? <AdminDiagnosticsView /> : <Navigate to="/" replace />
                  }
                />
              </Routes>
            </div>
          </div>
        </main>
      </div>

      <ManualTaskModal
        isOpen={manualModalState.isOpen}
        mode={manualModalState.mode}
        initialData={manualModalState.initialData}
        fallbackNotice={manualModalState.fallbackNotice}
        onClose={closeManualModal}
        onSaveCreate={createManualTask}
        onSaveEdit={updateTask}
      />

      {isWeeklyPlannerOpen && (
        <WeeklyPlannerModal
          activeTasksCount={activeTasksCount}
          onClose={() => setIsWeeklyPlannerOpen(false)}
          onConfirmBatch={async (cardsPayload) => {
            await createTasksBatch(cardsPayload);
            navigate('/');
          }}
        />
      )}

      <LevelUpCelebration
        isOpen={Boolean(levelUpState)}
        newLevel={levelUpState?.newLevel || userStats.level}
        badges={levelUpState?.badges || []}
        onClose={() => setLevelUpState(null)}
      />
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
