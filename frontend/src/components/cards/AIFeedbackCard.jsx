export default function AIFeedbackCard() {
  return (
    <article className="break-inside-avoid bg-surface-container-low rounded-2xl p-space-lg transition-all duration-200 relative overflow-hidden shadow-sm">
      <div className="flex items-center justify-between mb-space-md">
        <div className="flex items-center gap-space-xs">
          <div className="w-6 h-6 rounded-lg bg-primary-container flex items-center justify-center text-on-primary-container">
            <span className="material-symbols-outlined text-[15px]">auto_awesome</span>
          </div>
          <span className="font-headline-sm text-headline-sm text-primary">Refinamento de Contexto IA</span>
        </div>
        <span className="font-code-sm text-code-sm text-outline">Ação Necessária</span>
      </div>
      
      <p className="font-body-lg text-body-lg text-on-surface mb-space-md">
        A tarefa <strong className="text-primary font-medium">"Fazer projeto"</strong> é muito ampla. Pode me dar mais detalhes?
      </p>
      
      <form className="flex flex-col gap-space-md" onSubmit={(e) => e.preventDefault()}>
        <div className="flex flex-col gap-space-xxs">
          <label className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Qual a linguagem ou stack de programação?</label>
          <input className="w-full bg-surface-container-lowest rounded-xl px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-high transition-colors" placeholder="Ex: React, TypeScript, Node.js..." type="text" />
        </div>
        
        <div className="flex flex-col gap-space-xxs">
          <label className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">Qual o prazo ou objetivo principal da primeira entrega?</label>
          <input className="w-full bg-surface-container-lowest rounded-xl px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-high transition-colors" placeholder="Ex: MVP funcional até sexta-feira..." type="text" />
        </div>
        
        <div className="flex items-center justify-between pt-space-xs mt-space-xs">
          <span className="font-body-sm text-body-sm text-outline hidden sm:inline">IA quebrará em passos de 20 min</span>
          <button className="w-full sm:w-auto flex items-center justify-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary font-label-md text-label-md transition-all" type="submit">
            <span>Confirmar para desmembrar com IA</span>
            <span className="font-code-sm text-code-sm opacity-80">↵ Enter</span>
          </button>
        </div>
      </form>
    </article>
  );
}
