import { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import AIFeedbackCard from './components/ai/AIFeedbackCard';
import ManualTaskModal from './components/kanban/ManualTaskModal';
import GamificationBar from './components/layout/GamificationBar';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import useTasks from './hooks/useTasks';
import AuthView from './views/AuthView';
import KanbanView from './views/KanbanView';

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
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
    updateTask,
    toggleSubtask,
    addSubtask,
    editSubtask,
    deleteSubtask,
    reorderSubtasks,
    reorderTasks,
    restructureTask,
    deleteTask,
    manualModalState,
    openManualModal,
    closeManualModal,
  } = useTasks({ initialUser: user });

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
          onAddTask={(text) => createTaskWithAI(text)}
          onOpenManualModal={openManualModal}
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
                      onOpenNewManualTask={() => openManualModal({ mode: 'create' })}
                    />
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

      <ManualTaskModal
        isOpen={manualModalState.isOpen}
        mode={manualModalState.mode}
        initialData={manualModalState.initialData}
        fallbackNotice={manualModalState.fallbackNotice}
        onClose={closeManualModal}
        onSaveCreate={createManualTask}
        onSaveEdit={updateTask}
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
