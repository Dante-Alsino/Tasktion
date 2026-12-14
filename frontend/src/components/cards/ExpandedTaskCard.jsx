import { useState } from 'react';

export default function ExpandedTaskCard({ task, onToggleSubtask, onDeleteTask, onAddSubtask, onRestructureTask }) {
  const [showAddStep, setShowAddStep] = useState(false);
  const [newStepText, setNewStepText] = useState("");

  const [showRestructure, setShowRestructure] = useState(false);
  const [restructureFeedback, setRestructureFeedback] = useState("");

  const completedCount = task.subtasks.filter(t => t.completed).length;
  const totalCount = task.subtasks.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const priorityColors = {
    'Fácil': 'bg-primary',
    'Médio': 'bg-secondary',
    'Demorado': 'bg-error'
  };

  const priorityColor = priorityColors[task.difficulty] || 'bg-primary';

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (newStepText.trim()) {
      onAddSubtask(task.id, newStepText);
      setNewStepText("");
      setShowAddStep(false);
    }
  };

  const handleRestructureSubmit = (e) => {
    e.preventDefault();
    if (restructureFeedback.trim()) {
      onRestructureTask(task.id, restructureFeedback);
      setRestructureFeedback("");
      setShowRestructure(false);
    }
  };

  return (
    <article className="break-inside-avoid bg-surface-container-low rounded-2xl p-space-lg transition-all duration-200 shadow-sm flex flex-col justify-between mb-space-lg">
      <div>
        {/* Header Meta */}
        <div className="flex items-center justify-between gap-space-md mb-space-md">
          <div className="flex items-center gap-space-xs flex-wrap">
            <span className="font-code-sm text-code-sm text-outline tracking-wider">{task.id}</span>
            <span className="px-space-xs py-space-xxs rounded bg-surface-container-highest text-on-surface-variant font-label-sm text-label-sm">
              {task.difficulty}
            </span>
            <div className={`flex items-center gap-space-xxs px-space-xs py-space-xxs rounded bg-surface-variant font-label-sm text-label-sm text-on-surface-variant`}>
              <span className={`w-1.5 h-1.5 rounded-full ${priorityColor} ${task.status === 'Em Andamento' ? 'animate-pulse' : ''}`}></span>
              <span>{task.status}</span>
            </div>
          </div>
          <button onClick={() => onDeleteTask(task.id)} className="text-outline hover:text-error transition-colors" title="Excluir Tarefa">
             <span className="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>

        {/* Title & Context */}
        <h3 className="font-headline-md text-headline-md text-on-surface mb-space-xs">
          {task.title}
        </h3>
        
        {/* Minimal Linear Step Progress */}
        <div className="bg-surface-container-lowest p-space-md rounded-xl mb-space-lg mt-space-md">
          <div className="flex items-center justify-between text-outline mb-space-xs">
            <span className="font-body-sm text-body-sm text-on-surface-variant">Passos de Ação</span>
            <span className="font-code-sm text-code-sm text-primary">{completedCount} / {totalCount} concluídos ({progressPercent}%)</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${progressPercent}%` }}></div>
          </div>
        </div>

        {/* Subtasks Gamified Checklist */}
        {totalCount > 0 && (
          <div className="flex flex-col gap-space-sm mb-space-lg">
            {task.subtasks.map((subtask) => (
              <div 
                key={subtask.id}
                className="group/item flex items-center justify-between p-space-sm rounded-xl bg-surface-container hover:bg-surface-container-high transition-colors cursor-pointer"
                onClick={() => onToggleSubtask(task.id, subtask.id)}
              >
                <div className="flex items-center gap-space-md min-w-0 flex-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover/item:scale-105 ${subtask.completed ? 'bg-primary text-on-primary' : 'bg-surface-variant text-outline'}`}>
                    <span className={`material-symbols-outlined text-[14px] transition-opacity ${subtask.completed ? '' : 'opacity-0 group-hover/item:opacity-100'}`}>check</span>
                  </div>
                  <span className={`font-body-md text-body-md break-words ${subtask.completed ? 'text-on-surface line-through opacity-60' : 'text-on-surface'}`}>
                    {subtask.text}
                  </span>
                </div>
                <span className={`font-code-sm text-code-sm shrink-0 ml-space-sm px-space-xs py-space-xxs rounded ${subtask.completed ? 'text-outline bg-surface-container-highest' : 'text-primary bg-primary-container/20'}`}>
                  +{subtask.xp_reward} XP
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {showAddStep && (
        <form onSubmit={handleAddSubmit} className="flex gap-2 mb-space-md">
          <input 
            type="text" 
            autoFocus
            className="flex-1 bg-surface-container-highest rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
            placeholder="Nome do passo..."
            value={newStepText}
            onChange={(e) => setNewStepText(e.target.value)}
          />
          <button type="submit" className="bg-primary text-on-primary rounded-lg px-3 py-2 text-sm font-medium">Salvar</button>
          <button type="button" onClick={() => setShowAddStep(false)} className="text-outline hover:text-on-surface px-2">Cancelar</button>
        </form>
      )}

      {showRestructure && (
        <form onSubmit={handleRestructureSubmit} className="flex flex-col gap-2 mb-space-md bg-surface-container-high p-space-sm rounded-xl">
          <span className="font-label-sm text-label-sm text-primary flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
            Como a IA deve reestruturar?
          </span>
          <textarea 
            autoFocus
            className="w-full bg-surface-container-lowest rounded-lg px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-1 focus:ring-primary resize-none h-16"
            placeholder="Ex: Menos passos, focado em backend..."
            value={restructureFeedback}
            onChange={(e) => setRestructureFeedback(e.target.value)}
          />
          <div className="flex justify-end gap-2 mt-1">
            <button type="button" onClick={() => setShowRestructure(false)} className="text-outline hover:text-on-surface px-3 py-1.5 text-sm">Cancelar</button>
            <button type="submit" className="bg-primary text-on-primary rounded-lg px-4 py-1.5 text-sm font-medium">Gerar Novo Plano</button>
          </div>
        </form>
      )}

      {/* Subtask Bottom Actions */}
      <div className="flex items-center justify-between gap-space-sm pt-space-xs flex-wrap">
        <button 
          onClick={() => { setShowAddStep(true); setShowRestructure(false); }}
          className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-surface-variant text-on-surface-variant hover:text-on-surface font-body-sm text-body-sm transition-colors" type="button"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          <span>Adicionar passo</span>
        </button>
        <button 
          onClick={() => { setShowRestructure(true); setShowAddStep(false); }}
          className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-primary-container/20 hover:bg-primary-container text-primary hover:text-on-primary-container font-label-md text-label-md transition-all" type="button"
        >
          <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
          <span>Reestruturar</span>
        </button>
      </div>
    </article>
  );
}
