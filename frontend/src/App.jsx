import { useState } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import GamificationBar from './components/GamificationBar'
import ExpandedTaskCard from './components/cards/ExpandedTaskCard'

function App() {
  const [userStats, setUserStats] = useState({
    level: 1,
    xp: 0,
    requiredXp: 150,
    streak: 0,
    record: 0,
    todayXP: 0,
    todayTasks: 0,
    totalTasksToDoToday: 0
  })

  const [tasks, setTasks] = useState([])

  const handleAddTask = (title) => {
    // Simulando a IA desmembrando a tarefa
    const newTask = {
      id: `TSK-${Math.floor(Math.random() * 1000)}`,
      title: title,
      difficulty: 'Médio',
      status: 'A Fazer',
      subtasks: [
        { id: 1, text: 'Pesquisar requisitos iniciais', xp: 20, completed: false },
        { id: 2, text: 'Configurar ambiente', xp: 30, completed: false },
        { id: 3, text: 'Implementar funcionalidade base', xp: 50, completed: false }
      ]
    }
    
    setTasks([newTask, ...tasks]);
    setUserStats(prev => ({
      ...prev,
      totalTasksToDoToday: prev.totalTasksToDoToday + 1
    }));
  }

  const handleToggleSubtask = (taskId, subtaskId) => {
    setTasks(prevTasks => {
      let xpGained = 0;
      let taskCompletedNow = false;

      const newTasks = prevTasks.map(task => {
        if (task.id === taskId) {
          const newSubtasks = task.subtasks.map(sub => {
            if (sub.id === subtaskId) {
              const isNowCompleted = !sub.completed;
              xpGained = isNowCompleted ? sub.xp : -sub.xp;
              return { ...sub, completed: isNowCompleted };
            }
            return sub;
          });

          // Update task status based on subtasks
          const allCompleted = newSubtasks.every(s => s.completed);
          const anyCompleted = newSubtasks.some(s => s.completed);
          
          let newStatus = 'A Fazer';
          if (allCompleted) {
            newStatus = 'Concluído';
            if (task.status !== 'Concluído') taskCompletedNow = true;
          } else if (anyCompleted) {
            newStatus = 'Em Andamento';
          }

          return { ...task, subtasks: newSubtasks, status: newStatus };
        }
        return task;
      });

      // Update user stats
      if (xpGained !== 0) {
        setUserStats(prev => {
          let newXp = prev.xp + xpGained;
          let newLevel = prev.level;
          let newRequiredXp = prev.requiredXp;

          if (newXp >= newRequiredXp) {
            newLevel += 1;
            newXp = newXp - newRequiredXp;
            newRequiredXp = Math.floor(newRequiredXp * 1.5); // Increase required XP for next level
          } else if (newXp < 0) {
            newXp = 0; // Don't go below 0 for now
          }

          return {
            ...prev,
            xp: newXp,
            level: newLevel,
            requiredXp: newRequiredXp,
            todayXP: Math.max(0, prev.todayXP + xpGained),
            todayTasks: taskCompletedNow ? prev.todayTasks + 1 : prev.todayTasks
          };
        });
      }

      return newTasks;
    });
  }

  const activeTasksCount = tasks.filter(t => t.status !== 'Concluído').length;

  return (
    <>
      <Sidebar userStats={userStats} />
      
      <div className="pl-sidebar-width">
        <Header 
          userStats={userStats} 
          activeTasksCount={activeTasksCount} 
          onAddTask={handleAddTask} 
        />
        
        <main className="relative pt-[107px] w-full px-gutter-desktop pb-space-2xl min-h-screen bg-background">
          <div className="flex flex-col w-full">
            
            {/* Subtle Ambient Glow Canvas */}
            <div className="relative w-full overflow-hidden">
              <div className="absolute -top-40 right-1/4 w-96 h-96 bg-primary-container/10 rounded-full blur-3xl pointer-events-none -z-10"></div>
              <div className="absolute top-80 -left-20 w-80 h-80 bg-secondary-container/10 rounded-full blur-3xl pointer-events-none -z-10"></div>
              
              <GamificationBar userStats={userStats} />
              
              {tasks.length === 0 ? (
                // Empty State
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-20 h-20 rounded-full bg-surface-container-high flex items-center justify-center text-outline mb-space-lg">
                    <span className="material-symbols-outlined text-[40px]">check_circle</span>
                  </div>
                  <h2 className="font-display-xl-mobile text-display-xl-mobile text-on-surface mb-space-md">Sua mesa está limpa.</h2>
                  <p className="font-body-lg text-body-lg text-outline max-w-md">
                    Use a barra de busca acima para definir seu próximo objetivo e deixe a IA desmembrá-lo em passos acionáveis.
                  </p>
                </div>
              ) : (
                // Kanban Layout
                <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg">
                  {/* Coluna A Fazer */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-space-md px-space-xs">
                      <span className="font-headline-sm text-headline-sm text-on-surface">A Fazer</span>
                      <span className="px-space-xs py-space-xxs rounded-full bg-surface-container text-outline font-code-sm text-code-sm">
                        {tasks.filter(t => t.status === 'A Fazer').length}
                      </span>
                    </div>
                    <div>
                      {tasks.filter(t => t.status === 'A Fazer').map(task => (
                        <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} />
                      ))}
                    </div>
                  </div>

                  {/* Coluna Em Andamento */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-space-md px-space-xs">
                      <span className="font-headline-sm text-headline-sm text-primary flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                        Em Andamento
                      </span>
                      <span className="px-space-xs py-space-xxs rounded-full bg-primary-container/20 text-primary font-code-sm text-code-sm">
                        {tasks.filter(t => t.status === 'Em Andamento').length}
                      </span>
                    </div>
                    <div>
                      {tasks.filter(t => t.status === 'Em Andamento').map(task => (
                        <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} />
                      ))}
                    </div>
                  </div>

                  {/* Coluna Concluído */}
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between mb-space-md px-space-xs opacity-60">
                      <span className="font-headline-sm text-headline-sm text-on-surface-variant flex items-center gap-2">
                        <span className="material-symbols-outlined text-[18px]">done_all</span>
                        Concluído
                      </span>
                      <span className="px-space-xs py-space-xxs rounded-full bg-surface-container text-on-surface-variant font-code-sm text-code-sm">
                        {tasks.filter(t => t.status === 'Concluído').length}
                      </span>
                    </div>
                    <div className="opacity-75">
                      {tasks.filter(t => t.status === 'Concluído').map(task => (
                        <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

          </div>
        </main>
      </div>
    </>
  )
}

export default App
