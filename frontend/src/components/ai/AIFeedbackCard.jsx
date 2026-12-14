export default function AIFeedbackCard({ data, onSubmit, onCancel }) {
  const handleSubmit = (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const answers = data.questions.map((_, i) => String(formData.get(`q_${i}`) || '').trim());
    onSubmit(answers);
  };

  return (
    <article className="col-span-full break-inside-avoid bg-surface-container-low rounded-2xl p-space-lg transition-all duration-200 relative overflow-hidden shadow-md border border-primary/30 mb-space-lg">
      <div className="flex items-center justify-between mb-space-md">
        <div className="flex items-center gap-space-xs">
          <div className="w-6 h-6 rounded-lg bg-primary-container flex items-center justify-center text-on-primary-container">
            <span className="material-symbols-outlined text-[15px] animate-pulse">
              auto_awesome
            </span>
          </div>
          <span className="font-headline-sm text-headline-sm text-primary">
            Refinamento de Contexto IA
          </span>
        </div>
        <button
          type="button"
          aria-label="Cancelar clarificação"
          onClick={onCancel}
          className="text-outline hover:text-on-surface"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      <p className="font-body-lg text-body-lg text-on-surface mb-space-md">
        Seu objetivo inicial está amplo. Responda rapidamente para a IA montar um plano sob medida:
      </p>

      <form className="flex flex-col gap-space-md" onSubmit={handleSubmit}>
        {data.questions.map((question, index) => (
          <div key={question} className="flex flex-col gap-space-xxs">
            <label
              htmlFor={`clarify-q-${index}`}
              className="font-label-sm text-label-sm text-on-surface-variant tracking-wider"
            >
              {question}
            </label>
            <input
              id={`clarify-q-${index}`}
              name={`q_${index}`}
              className="w-full bg-surface-container-lowest rounded-xl px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:bg-surface-container-high transition-colors border border-outline-variant/40 focus:ring-2 focus:ring-primary/50"
              placeholder="Sua resposta..."
              type="text"
              required
            />
          </div>
        ))}

        <div className="flex items-center justify-end pt-space-xs mt-space-xs">
          <button
            className="flex items-center justify-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container hover:bg-primary text-on-primary-container hover:text-on-primary font-label-md text-label-md transition-all shadow-sm"
            type="submit"
          >
            <span>Confirmar Respostas</span>
            <span className="material-symbols-outlined text-[18px]">send</span>
          </button>
        </div>
      </form>
    </article>
  );
}
