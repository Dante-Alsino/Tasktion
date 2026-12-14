import { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import GamificationBar from './components/GamificationBar'
import ExpandedTaskCard from './components/cards/ExpandedTaskCard'
import AIFeedbackCard from './components/cards/AIFeedbackCard'

function ComingSoon({ title, icon, description }) {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-center h-full">
      <div className="w-24 h-24 rounded-3xl bg-surface-container flex items-center justify-center text-primary mb-space-lg shadow-sm">
        <span className="material-symbols-outlined text-[48px]">{icon}</span>
      </div>
      <h2 className="font-display-sm text-display-sm text-on-surface mb-space-md">{title}</h2>
      <p className="font-body-lg text-body-lg text-outline max-w-md">
        {description}
      </p>
      <div className="mt-space-lg px-space-md py-space-xs rounded-full bg-surface-container-highest text-on-surface-variant font-label-md text-label-md">
        Em Desenvolvimento
      </div>
    </div>
  )
}

function App() {
  const [userStats, setUserStats] = useState({
    level: 1, xp: 0, requiredXp: 150, streak: 0, record: 0, todayXP: 0, todayTasks: 0, totalTasksToDoToday: 0
  })

  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [aiClarification, setAiClarification] = useState(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [originalTaskContext, setOriginalTaskContext] = useState("")

  const API_URL = "http://localhost:8000/api"

  // Load initial data
  useEffect(() => {
    const loadData = async () => {
      try {
        const [userRes, tasksRes] = await Promise.all([
          fetch(`${API_URL}/user`),
          fetch(`${API_URL}/tasks`)
        ])
        
        if (userRes.ok) {
          const userData = await userRes.json()
          // adapt required_xp to requiredXp etc
          setUserStats({
            level: userData.level,
            xp: userData.xp,
            requiredXp: userData.required_xp,
            streak: userData.streak,
            record: userData.record,
            todayXP: userData.today_xp,
            todayTasks: userData.today_tasks,
            totalTasksToDoToday: userData.total_tasks_to_do_today
          })
        }
        
        if (tasksRes.ok) {
          const tasksData = await tasksRes.json()
          setTasks(tasksData)
        }
      } catch (error) {
        console.error("Erro ao carregar dados:", error)
      } finally {
        setLoading(false)
      }
    }
    
    loadData()
  }, [])

  const fetchUserStats = async () => {
    try {
      const res = await fetch(`${API_URL}/user`)
      if (res.ok) {
        const userData = await res.json()
        setUserStats(prev => ({
          ...prev,
          level: userData.level,
          xp: userData.xp,
          requiredXp: userData.required_xp,
          todayXP: userData.today_xp,
          todayTasks: userData.today_tasks
        }))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleAddTask = async (title) => {
    setIsProcessing(true)
    setOriginalTaskContext(title)
    try {
      const response = await fetch(`${API_URL}/breakdown`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task_text: title })
      })
      
      const data = await response.json()
      
      if (data.status === 'clarification_needed') {
        setAiClarification({ questions: data.questions })
      } else if (data.status === 'success') {
        setTasks([data.task, ...tasks])
        setAiClarification(null)
      }
    } catch (error) {
      console.error("Erro ao gerar tarefa:", error)
      alert("Falha ao comunicar com a IA. Verifique se o backend está rodando e a API Key configurada.")
    } finally {
      setIsProcessing(false)
    }
  }

  const handleClarificationSubmit = async (answers) => {
    // Junta o contexto original com as respostas do usuário
    const combinedContext = `Objetivo inicial: ${originalTaskContext}. Detalhes adicionais: ${answers.join(" | ")}`
    setAiClarification(null)
    await handleAddTask(combinedContext)
  }

  const handleToggleSubtask = async (taskId, subtaskId) => {
    // Encontra o estado atual da subtarefa
    const task = tasks.find(t => t.id === taskId)
    const subtask = task.subtasks.find(s => s.id === subtaskId)
    
    // Otimista: Atualiza UI instantaneamente (opcional, aqui vamos apenas mandar pra API e recarregar a Task)
    try {
      const res = await fetch(`${API_URL}/subtasks/${subtaskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !subtask.completed })
      })
      
      if (res.ok) {
        // Recarregar tarefas para atualizar status e progresso
        const tasksRes = await fetch(`${API_URL}/tasks`)
        const tasksData = await tasksRes.json()
        setTasks(tasksData)
        
        // Atualizar XP
        await fetchUserStats()
      }
    } catch (error) {
      console.error("Erro ao completar subtarefa:", error)
    }
  }

  const handleDeleteTask = async (taskId) => {
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}`, { method: 'DELETE' })
      if (res.ok) {
        setTasks(prev => prev.filter(t => t.id !== taskId))
      }
    } catch (error) {
      console.error("Erro ao excluir tarefa:", error)
    }
  }

  const handleAddSubtask = async (taskId, text) => {
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/subtasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      })
      if (res.ok) {
        const tasksRes = await fetch(`${API_URL}/tasks`)
        const tasksData = await tasksRes.json()
        setTasks(tasksData)
      }
    } catch (error) {
      console.error("Erro ao adicionar passo manual:", error)
    }
  }

  const handleRestructureTask = async (taskId, feedback) => {
    setIsProcessing(true)
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/rebuild`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback })
      })
      if (res.ok) {
        const tasksRes = await fetch(`${API_URL}/tasks`)
        const tasksData = await tasksRes.json()
        setTasks(tasksData)
      } else {
        alert("Falha ao reestruturar tarefa com a IA.")
      }
    } catch (error) {
      console.error("Erro ao reestruturar:", error)
    } finally {
      setIsProcessing(false)
    }
  }

  const activeTasksCount = tasks.filter(t => t.status !== 'Concluído').length;

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-background text-on-surface">Carregando seus dados...</div>
  }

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
            
            <div className="relative w-full overflow-hidden">
              <div className="absolute -top-40 right-1/4 w-96 h-96 bg-primary-container/10 rounded-full blur-3xl pointer-events-none -z-10"></div>
              
              <GamificationBar userStats={userStats} />
              
              {isProcessing && (
                <div className="w-full flex items-center justify-center p-space-xl bg-surface-container-low rounded-2xl mb-space-lg shadow-sm border border-primary/20">
                  <div className="flex items-center gap-space-md text-primary">
                    <span className="material-symbols-outlined text-[24px] animate-spin">autorenew</span>
                    <span className="font-headline-sm">A Inteligência Artificial está arquitetando seu plano...</span>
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
                <Route path="/" element={
                  tasks.length === 0 && !aiClarification && !isProcessing ? (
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
                      <div className="flex flex-col">
                        <div className="flex items-center justify-between mb-space-md px-space-xs">
                          <span className="font-headline-sm text-headline-sm text-on-surface">A Fazer</span>
                          <span className="px-space-xs py-space-xxs rounded-full bg-surface-container text-outline font-code-sm text-code-sm">
                            {tasks.filter(t => t.status === 'A Fazer').length}
                          </span>
                        </div>
                        <div>
                          {tasks.filter(t => t.status === 'A Fazer').map(task => (
                            <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} onDeleteTask={handleDeleteTask} onAddSubtask={handleAddSubtask} onRestructureTask={handleRestructureTask} />
                          ))}
                        </div>
                      </div>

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
                            <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} onDeleteTask={handleDeleteTask} onAddSubtask={handleAddSubtask} onRestructureTask={handleRestructureTask} />
                          ))}
                        </div>
                      </div>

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
                            <ExpandedTaskCard key={task.id} task={task} onToggleSubtask={handleToggleSubtask} onDeleteTask={handleDeleteTask} onAddSubtask={handleAddSubtask} onRestructureTask={handleRestructureTask} />
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                } />
                
                <Route path="/foco" element={
                  <ComingSoon 
                    title="Modo Foco IA" 
                    icon="psychology"
                    description="Em breve a IA vai organizar a sua agenda do dia bloqueando distrações e selecionando a tarefa mais importante para você atacar agora."
                  />
                } />
                
                <Route path="/progresso" element={
                  <ComingSoon 
                    title="Analytics & XP" 
                    icon="insights"
                    description="Um painel completo com seus gráficos de produtividade, histórico de missões e árvore de habilidades gamificada."
                  />
                } />
                
                <Route path="/configuracoes" element={
                  <ComingSoon 
                    title="Configurações do Workspace" 
                    icon="settings"
                    description="Personalize o tom de voz da IA, integre com outras ferramentas e configure seu perfil."
                  />
                } />
              </Routes>
            </div>

          </div>
        </main>
      </div>
    </>
  )
}

export default App
