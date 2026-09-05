# Núcleo do Projeto (Project Kernel)

**Visão Geral:** Uma aplicação web voltada à produtividade que combate a paralisia por análise. O sistema utiliza Inteligência Artificial para ler tarefas complexas, desmembrá-las em passos menores e acionáveis, categorizar a dificuldade e aplicar conceitos de gamificação. O foco da arquitetura é a autonomia do usuário, a resiliência do sistema e uma interface limpa que não sobrecarrega visualmente.

## 🛠️ Stack Tecnológica Base

- **Backend:** Python + FastAPI (Focado em endpoints RESTful rápidos e requisições assíncronas).
- **Banco de Dados:** PostgreSQL.
- **Integração IA:** Groq ou OpenRouter (com prompts estruturados para retornar exclusivamente JSON).
- **Frontend:** JavaScript (React ou Vue.js) + Tailwind CSS.
- **Infraestrutura:** Docker e Docker Compose (Ambiente de desenvolvimento padronizado).

## 📋 Requisitos Funcionais (O que o sistema DEVE fazer)

- **Entrada de Tarefas e Prazos (Input):** O usuário deve poder inserir uma tarefa principal em texto livre (ex: "Organizar a festa de aniversário") e, opcionalmente, definir uma Data de Vencimento (prazo final).
- **Processamento por IA (Desmembramento):** O backend deve enviar a tarefa para a IA, que retornará automaticamente subtarefas menores e estruturadas.
- **Categorização Automática:** A IA deve classificar a tarefa "pai" e as subtarefas em níveis de esforço/dificuldade: Fácil, Médio, Demorado.
- **Quadro Kanban Hierárquico (Interface):**
  - O quadro Kanban exibirá nas colunas (A Fazer, Em Andamento, Concluído) apenas as Tarefas Principais (Cards Pai).
  - As Subtarefas devem estar visualmente contidas dentro do card da Tarefa Principal (ex: formato de checklist, sanfona/accordion ou modal de expansão).
  - Cada Tarefa Principal deve ter uma Barra de Progresso visual (ex: 2/5 subtarefas concluídas), preenchida conforme as subtarefas internas são marcadas.
  - Cards com a data de vencimento próxima ou atrasada devem receber destaque visual (ex: bordas ou ícones vermelhos).
- **Controle Manual (CRUD / Plano B):** O usuário deve ter controle total sobre o conteúdo. É obrigatório poder editar o texto de uma subtarefa gerada pela IA, excluí-la ou adicionar novos passos manualmente.
- **Sistema de Esclarecimento (Feedback Loop):** Se a tarefa original inserida for muito vaga (ex: "Fazer projeto"), a IA deve devolver perguntas em vez de subtarefas, exigindo que o usuário dê mais contexto antes de gerar a lista.
- **Correção de Rota (Refação):** Se o usuário achar que o desmembramento feito pela IA ficou ruim, o sistema deve oferecer a opção "Reestruturar", abrindo um espaço para o usuário explicar o que faltou para a IA tentar novamente.
- **Gamificação Básica:** O sistema deve conceder pontos (XP) ao usuário quando ele concluir subtarefas e tarefas. A pontuação deve ser baseada na categoria de dificuldade (tarefas "Demoradas" rendem mais pontos que as "Fáceis").

## ⚙️ Requisitos Não Funcionais (Como o sistema deve se comportar)

- **Comunicação Assíncrona:** As chamadas para a API de IA via FastAPI devem ser puramente assíncronas (async/await) para garantir que o servidor não trave aguardando a resposta externa.
- **Resiliência e Fallback da IA:** O backend deve possuir timeouts configurados e validação rigorosa de dados (utilizando o Pydantic do FastAPI). Se a IA falhar, der timeout ou retornar um JSON quebrado, o frontend não deve travar, mas sim exibir um alerta graciosamente (ex: "A IA está indisponível no momento") e manter o usuário no controle manual.
- **Segurança de Chaves:** A chave da API de IA deve ficar estritamente no backend via variáveis de ambiente (.env), jamais sendo enviada ou exposta no frontend.
- **Infraestrutura Portátil:** O projeto deve utilizar docker-compose para que o banco PostgreSQL e a aplicação FastAPI subam simultaneamente com um único comando (docker compose up), facilitando o desenvolvimento.
- **Responsividade:** A interface Kanban e a expansão dos cards pai devem ser projetadas Mobile First, funcionando perfeitamente em telas menores e em desktops.

## 🔄 Fluxos Principais de Ação (User Journeys)

### Fluxo Direto (Caminho Feliz):

1. O usuário digita "Limpar a casa para visita".
2. FastAPI aciona a IA de forma assíncrona.
3. IA devolve 4 subtarefas.
4. Frontend renderiza um único card ("Limpar a casa...") na coluna "A Fazer".
5. O usuário clica/expande o card, vê o checklist e marca "Varrer" como concluído.
6. A barra de progresso do card vai para 25% e o usuário ganha pontos.
7. Ao marcar tudo, o card pai sugere a movimentação ou se move automaticamente para "Concluído".

### Fluxo de Ambiguidade:

1. O usuário digita "Estudar".
2. A IA percebe a falta de contexto e não gera subtarefas.
3. Frontend exibe as perguntas da IA: "Estudar o quê? Para quando? Qual a sua dificuldade no assunto?".
4. O usuário responde com os detalhes.
5. A IA, agora com contexto, gera o checklist corretamente.

### Fluxo Manual / Falha de API:

1. O usuário cria uma tarefa, mas a API do Groq/OpenRouter está fora do ar.
2. O backend detecta a falha e avisa o frontend.
3. O sistema exibe: "Nossa IA está descansando. Mas você pode criar seus passos manualmente!".
4. O card pai é criado vazio e o usuário insere as subtarefas digitando-as no próprio checklist do card.