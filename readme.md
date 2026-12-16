# Tasktion

**Tasktion** é uma aplicação web de produtividade orientada à execução que combate a paralisia por análise. Ela combina **Inteligência Artificial multi-provedor**, um **Quadro Kanban hierárquico** com subtarefas em checklist, **Modo Foco (Pomodoro)** e **gamificação determinística** (XP, níveis, ofensiva, gráficos e conquistas) em uma arquitetura multi-usuário com isolamento completo de dados.

---

## Principais Funcionalidades

- **Multi-usuário & Autenticação JWT:** Cadastro e login com e-mail/senha protegidos por **Argon2id** e tokens **JWT (PyJWT)**, com isolamento rigoroso de tarefas, estatísticas e configurações por `user_id`.
- **Motor de IA Multi-provedor (5 Provedores + BYOK):** Suporte nativo via protocolo HTTP compatível com OpenAI (`httpx` assíncrono) para **Groq**, **OpenAI (GPT)**, **Google Gemini**, **OpenRouter** e **Ollama (local)**. Cada usuário pode usar a configuração global do servidor ou salvar sua própria chave (`custom_api_key`, retornada sempre mascarada pela API) na aba *Configurações*, com botão de **Testar Conexão** ao vivo.
- **Desmembramento Inteligente, Clarificação e Quick Wins:**
  - Objetivos vagos acionam o loop de **Refinamento de Contexto IA** (perguntas de clarificação antes de gerar o plano).
  - Tarefas geradas recebem título conciso (`suggested_title`), dificuldade (`Fácil`, `Médio`, `Demorado`), subtarefas com estimativa de tempo e um **Quick Win** (*Primeiro Passo de 2 min*).
  - **Reestruturação Segura:** Permite explicar o que ajustar na tarefa preservando subtarefas já concluídas (`preserve_completed=True`).
  - **Resiliência (`503 AI_UNAVAILABLE`):** Caso o provedor de IA esteja indisponível ou exceda o timeout, o frontend abre automaticamente o modal de criação manual pré-preenchido com o texto digitado.
- **Quadro Kanban Hierárquico & CRUD Completo:**
  - Colunas `A Fazer`, `Em Andamento` e `Concluído` com **Drag-and-Drop** (`@dnd-kit`) e persistência de ordem (`position`) tanto para cards quanto para subtarefas.
  - Cards com **Accordion** (expandir/recolher mantendo resumo de progresso visível), prazos (`due_date`) com alerta de atraso, tags, códigos sequenciais (`TSK-001`), edição/exclusão inline de subtarefas, **Filtros combinados** (busca, dificuldade, tag e atrasadas), **Optimistic UI** com rollback automático e **Toast com Desfazer** na exclusão de tarefas.
- **Modo Foco de IA (Pomodoro):** Recomendação automática da próxima subtarefa ideal (*Quick Wins* e tarefas em andamento/atrasadas priorizadas), timer Pomodoro (`25 min` foco / `5 min` pausa) e conclusão focada com **bônus de `+15% XP`**.
- **Progresso, Analytics & Gamificação Determinística:**
  - Níveis e XP necessários derivados de forma 100% determinística de `total_xp` (simetria exata ao marcar/desmarcar subtarefas, sem exploits e sem XP negativo).
  - Ofensiva diária (`streak` e `record_streak`), gráficos de XP dos últimos 7 dias, heatmap de 30 dias, barra de meta diária, celebração de **Level Up** e catálogo de **8 conquistas (badges)** idempotentes.
- **Interface Responsiva Light/Dark:** Tema claro e escuro baseado em tokens CSS RGB sem *flash* no carregamento e navegação *Mobile-First* com *Drawer* lateral.

---

## Stack Tecnológica

- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0 (Assíncrono com `asyncpg`), Alembic, Pydantic v2 (`pydantic-settings`), `pwdlib[argon2]`, `PyJWT`, `httpx`
- **Banco de Dados:** PostgreSQL 15
- **Frontend:** React 19, Vite 8, Tailwind CSS 3, React Router 7, `@dnd-kit`
- **Testes & Qualidade:** Pytest (`pytest-asyncio`, `pytest-cov`, `httpx`), Vitest (`@testing-library/react`, `@testing-library/user-event`, `@vitest/coverage-v8`, `jsdom`), `oxlint`
- **Infraestrutura:** Docker (imagens não-root `python:3.12-slim` e `node:22-alpine`) e Docker Compose v2 com `healthcheck`

---

## Como Executar o Projeto

### 1. Pré-requisitos

- **Com Docker (Recomendado):** [Docker](https://docs.docker.com/get-docker/) e Docker Compose v2 instalados e em execução.
- **Execução Local (Sem Docker):** Python 3.12+, Node.js 22+ (`npm`) e PostgreSQL 15+ rodando localmente.
- **IA (Opcional para uso manual, necessário para desmembramento por IA):** Uma chave de API em **Groq** (gratuita), **OpenAI**, **Google Gemini**, **OpenRouter** ou uma instância local do **Ollama**.

### 2. Configurar Variáveis de Ambiente

Crie o arquivo `.env` na raiz do projeto a partir de [`.env.example`](.env.example):

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS (Bash):**
```bash
cp .env.example .env
```

Edite o `.env` conforme seu ambiente:

```env
ENVIRONMENT=development

# Banco de dados PostgreSQL
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=tasktion
SQL_ECHO=false

# Segredo JWT (em produção, gere um segredo forte com secrets.token_urlsafe(48))
JWT_SECRET_KEY=dev-only-insecure-secret-change-me-before-production

# Origens permitidas no CORS (separadas por vírgula)
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Provedor padrão de IA: groq | openai | gemini | openrouter | ollama
IA_PROVIDER=groq
IA_MODEL=openai/gpt-oss-20b
IA_API_KEY=sua_chave_de_api_aqui
OLLAMA_BASE_URL=http://host.docker.internal:11434/v1

# Frontend
VITE_API_URL=http://localhost:8000/api
```

> **Segurança em Produção:** Quando `ENVIRONMENT=production`, a aplicação bloqueia a inicialização caso `JWT_SECRET_KEY` continue com o valor padrão de desenvolvimento ou caso `CORS_ORIGINS` contenha `"*"`. Gere um segredo seguro com:
> ```bash
> python -c "import secrets; print(secrets.token_urlsafe(48))"
> ```

---

### 3. Opção A — Rodando com Docker Compose (Recomendado)

```bash
# Construir as imagens e subir db, backend e frontend
docker compose up -d --build
```

O `entrypoint.sh` do backend aguarda o PostgreSQL ficar saudável (`healthcheck`), executa automaticamente `alembic upgrade head` e inicia o Uvicorn. O frontend só inicia após o `/health` do backend responder `200 OK`.

#### Endereços Disponíveis

| Serviço | URL | Descrição |
| :--- | :--- | :--- |
| **Frontend (Web)** | [http://localhost:5173](http://localhost:5173) | Interface principal do Tasktion |
| **Backend (Health)** | [http://localhost:8000/health](http://localhost:8000/health) | Status da API e conectividade com o PostgreSQL |
| **Swagger UI (OpenAPI)** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentação interativa da API |
| **PostgreSQL** | `127.0.0.1:5432` | Banco de dados (exposto apenas em loopback) |

#### Comandos Úteis do Docker Compose

```bash
docker compose ps                   # Verificar saúde dos containers
docker compose logs -f backend      # Acompanhar logs da API
docker compose down                 # Parar containers mantendo os dados do banco
docker compose down -v              # Parar containers e resetar o volume do banco
```

---

### 4. Opção B — Rodando Localmente (Sem Docker)

#### Banco de Dados
Crie o banco `tasktion` no PostgreSQL local:
```sql
CREATE DATABASE tasktion;
```

#### Backend (FastAPI + Alembic)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt -r requirements-dev.txt

$env:DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/tasktion"
$env:IA_API_KEY="sua_chave_aqui"

alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Linux / macOS (Bash):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt

export DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/tasktion"
export IA_API_KEY="sua_chave_aqui"

alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

---

## Autenticação JWT & Multi-usuário

Todas as rotas de negócio (`/api/tasks`, `/api/subtasks`, `/api/ai`, `/api/focus`, `/api/user`) exigem o cabeçalho `Authorization: Bearer <access_token>`.

1. **Cadastro:** `POST /api/auth/register` com `name`, `email` e `password` (mín. 8 caracteres) cria o usuário com senha em hash **Argon2id**, inicializa `UserSettings` e já retorna o token JWT.
2. **Login:** `POST /api/auth/login` valida credenciais e retorna o token JWT + perfil do usuário.
3. **Sessão Atual:** `GET /api/auth/me` retorna os dados atualizados do usuário autenticado.
4. **Isolamento:** Todas as consultas filtram por `user_id == current_user.id`. Tentativas de acessar recursos de outro usuário retornam `404 Not Found` (evitando vazamento de existência de IDs).

---

## Configuração dos 5 Provedores de IA

O Tasktion usa um adapter unificado (`backend/app/services/ai_service.py`) compatível com o endpoint `/chat/completions` (OpenAI-compatible), permitindo alternar entre 5 provedores sem instalar SDKs proprietários:

| Provedor (`IA_PROVIDER`) | Endpoint Padrão | Exemplos de Modelos (`IA_MODEL`) | Chave de API |
| :--- | :--- | :--- | :--- |
| **`groq`** *(padrão)* | `https://api.groq.com/openai/v1` | `openai/gpt-oss-20b`, `llama-3.3-70b-versatile` | `gsk_...` ([console.groq.com](https://console.groq.com/keys)) |
| **`openai`** | `https://api.openai.com/v1` | `gpt-4o-mini`, `gpt-4.1-mini` | `sk-...` ([platform.openai.com](https://platform.openai.com/api-keys)) |
| **`gemini`** | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash`, `gemini-2.5-pro` | `AIza...` ([aistudio.google.com](https://aistudio.google.com/apikey)) |
| **`openrouter`** | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini`, `google/gemini-2.5-flash` | `sk-or-...` ([openrouter.ai](https://openrouter.ai/keys)) |
| **`ollama`** | `OLLAMA_BASE_URL` (`http://host.docker.internal:11434/v1`) | `llama3.2`, `qwen2.5:7b` | Não obrigatória |

### Prioridade de Resolução (BYOK — Bring Your Own Key)
1. Se o usuário configurou provedor, modelo e/ou `custom_api_key` na aba **Configurações** (`PATCH /api/user/settings`), esses valores têm prioridade para as chamadas daquele usuário.
2. Caso não tenha chave própria cadastrada, o backend utiliza a chave global `IA_API_KEY` do `.env` (quando o provedor escolhido corresponde ao provedor padrão ou quando configurada globalmente).
3. As respostas da API **nunca** devolvem a `custom_api_key` em texto puro — apenas `has_custom_api_key: true` e o campo `custom_api_key` mascarado (ex.: `AIza...90ab`).
4. Use o botão **Testar Conexão com IA** (`POST /api/ai/test-connection`) na aba Configurações para validar credenciais e latência em tempo real.

---

## Migrações de Banco de Dados (Alembic)

O schema nunca é criado com `Base.metadata.create_all()` no código da aplicação; toda alteração é versionada em `backend/alembic/versions/`.

```bash
# Aplicar todas as migrações pendentes (via Docker)
docker compose exec backend alembic upgrade head

# Ver revisão atual e histórico
docker compose exec backend alembic current
docker compose exec backend alembic history

# Reverter a última migração
docker compose exec backend alembic downgrade -1

# Criar uma nova migração autogerada após alterar models
docker compose exec backend alembic revision --autogenerate -m "descricao_da_mudanca"
```

---

## Suíte Completa de Testes Automatizados (4 Camadas)

O projeto possui testes automatizados cobrindo regras puras de domínio, integração real com PostgreSQL 15, jornada E2E de usuário, componentes React/Vitest, análise estática (`oxlint`) e build de produção:

| Camada | Ferramentas | Localização | Meta de Qualidade |
| :--- | :--- | :--- | :--- |
| **1. Unitários Backend** | `pytest` | `backend/tests/unit/` | Segurança JWT/Argon2, matemática determinística de XP/streak/badges, schemas/prompts de IA, config e guardas arquiteturais |
| **2. Integração Backend & DB** | `pytest`, `pytest-asyncio`, `httpx` | `backend/tests/integration/` | Migrações Alembic (`upgrade`/`downgrade`), `CASCADE`, Auth JWT, isolamento multi-usuário, CRUD/filtros/reordenação, 5 provedores de IA + `503`, Foco `+15% XP` e Analytics |
| **3. Jornada E2E API** | `pytest`, `httpx` | `backend/tests/e2e/` | Fluxo completo do zero: `/health` → cadastro → login → BYOK Gemini → clarificação IA + Quick Win → tarefa manual atrasada + filtros → edição/reordenação → rebuild seguro → Foco Pomodoro `+15% XP` → Level Up + Badges + Analytics 30d → isolamento de 2º usuário |
| **4. Unitários, UI & Build Frontend** | `Vitest`, Testing Library, `v8`, `oxlint`, `Vite` | `frontend/src/__tests__/` | `api.js`, `usePomodoro`, Auth, Tema Dark/Light + Mobile Drawer, `TaskCard` Accordion, Optimistic UI + Rollback, Fallback `503`, Undo Delete, Focus/Analytics/Settings |

### Executando Toda a Suíte em Um Único Comando

Com o Docker Compose rodando (`docker compose up -d`), execute na raiz do repositório (Windows PowerShell):

```powershell
.\scripts\run_all_tests.ps1
```

O script executa sequencialmente e falha imediatamente (*fail-fast*) em caso de erro:
1. Validação do `docker-compose.yml` (`docker compose config --quiet`).
2. **Backend (Unit + Integration + E2E):** `pytest --cov=app --cov-report=term-missing --cov-fail-under=85 -W error::DeprecationWarning` dentro do container `tasktion_backend` contra PostgreSQL 15 real.
3. **Frontend Lint:** `npm run lint` (`oxlint`, exige **0 erros**).
4. **Frontend Testes + Cobertura:** `npm run test:coverage` (`vitest run --coverage`, exige **100% passando** e cobertura de linhas **`>= 80%`**).
5. **Frontend Build de Produção:** `npm run build` (Vite bundle limpo).
6. **Smoke Check ao Vivo:** `GET http://localhost:8000/health` validando `status == "ok"` e `database == "connected"`.

> **Flags úteis do script:**
> - `.\scripts\run_all_tests.ps1 -SkipSmoke` — Pula a verificação HTTP em `localhost:8000/health`.
> - `.\scripts\run_all_tests.ps1 -SkipBackend -SkipSmoke` — Executa validação do Compose + Lint, Testes/Cobertura e Build do Frontend sem depender do daemon Docker ativo.
> - `.\scripts\run_all_tests.ps1 -UseDockerFrontend` — Executa lint, testes e build do frontend dentro do container `tasktion_frontend`.

### Comandos Individuais

```powershell
# Backend (todos os testes + cobertura >= 85% + zero DeprecationWarnings)
docker compose exec -T backend pytest --cov=app --cov-report=term-missing --cov-fail-under=85 -W error::DeprecationWarning

# Backend (apenas E2E)
docker compose exec -T backend pytest tests/e2e/test_full_user_journey.py -v

# Frontend (na pasta frontend/)
npm run lint
npm run test:coverage
npm run build
```

---

## Estrutura do Projeto

```text
tasktion/
├── .env.example                      # Modelo de variáveis de ambiente
├── docker-compose.yml                # Orquestração PostgreSQL 15 + Backend + Frontend
├── readme.md                         # Documentação principal
├── scripts/
│   └── run_all_tests.ps1             # Runner unificado da suíte (4 camadas + Smoke)
├── backend/
│   ├── Dockerfile                    # Multi-stage (base / dev / runtime) não-root
│   ├── alembic.ini                   # Configuração Alembic
│   ├── pytest.ini                    # Configuração Pytest (asyncio_mode=auto, markers)
│   ├── .coveragerc                   # Configuração coverage.py (greenlet + thread)
│   ├── entrypoint.sh                 # Aplica `alembic upgrade head` antes do Uvicorn
│   ├── requirements.txt              # Dependências de runtime
│   ├── requirements-dev.txt          # Dependências de testes (pytest, coverage)
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/                 # 0001_initial_schema.py, 0002_expand_ai_providers.py
│   ├── app/
│   │   ├── main.py                   # App factory, lifespan, CORS, handler 503 e routers
│   │   ├── core/                     # config.py, database.py, security.py
│   │   ├── models/                   # user.py, task.py, gamification.py
│   │   ├── schemas/                  # auth.py, user.py, task.py, ai.py, gamification.py
│   │   ├── services/                 # auth_service.py, ai_service.py, gamification_service.py
│   │   └── routers/                  # health.py, auth.py, users.py, tasks.py, subtasks.py, ai.py, focus.py
│   └── tests/
│       ├── conftest.py               # Fixtures de DB isolado, AsyncClient e JWT
│       ├── unit/                     # Testes puros de domínio e guardas estáticas
│       ├── integration/              # Testes contra PostgreSQL 15 real
│       └── e2e/                      # test_full_user_journey.py
└── frontend/
    ├── Dockerfile                    # Node 22 Alpine não-root
    ├── package.json                  # Scripts dev, build, lint, test, test:coverage
    ├── tailwind.config.js            # Tokens RGB Light/Dark e tipografia
    ├── vite.config.js                # Proxy /api + configuração Vitest & v8 coverage
    └── src/
        ├── App.jsx                   # Providers globais, rotas e views autenticadas
        ├── theme.css                 # Tokens de cor Light/Dark
        ├── services/api.js           # Cliente HTTP centralizado (Bearer JWT + erros tipados)
        ├── contexts/                 # AuthContext, ThemeContext, ToastContext
        ├── hooks/                    # useTasks (Optimistic UI + Undo), usePomodoro
        ├── views/                    # AuthView, KanbanView, FocusView, AnalyticsView, SettingsView
        ├── components/               # layout/, kanban/, ai/, ui/
        └── __tests__/                # unit/ e components/ (Vitest + Testing Library)
```

---

## Principais Endpoints da API

### Saúde & Autenticação
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/health` | Verifica disponibilidade da API e conexão com o PostgreSQL |
| `POST` | `/api/auth/register` | Cria nova conta (Argon2id) e retorna token JWT |
| `POST` | `/api/auth/login` | Autentica usuário e retorna token JWT |
| `GET` | `/api/auth/me` | Retorna perfil e nível atual do usuário autenticado |

### Usuário, Analytics & Configurações
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/user/stats` | Nível, XP atual/necessário, `total_xp`, `streak` e `record_streak` |
| `GET` | `/api/user/analytics` | Série histórica de 7/30 dias, progresso da meta diária e 8 badges |
| `GET` | `/api/user/settings` | Preferências de tema, metas, Pomodoro e IA (com `custom_api_key` mascarada) |
| `PATCH` | `/api/user/settings` | Atualiza provedor de IA, modelo, `custom_api_key`, estilo e metas |

### Tarefas & Subtarefas (Kanban)
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/tasks` | Lista tarefas do usuário com filtros (`search`, `difficulty`, `tag`, `overdue`) |
| `POST` | `/api/tasks` | Cria tarefa manual (com `due_date`, `tags`, `difficulty` e subtarefas opcionais) |
| `GET` | `/api/tasks/{task_id}` | Detalha uma tarefa específica do usuário |
| `PATCH` | `/api/tasks/{task_id}` | Atualiza título, status, dificuldade, prazo ou tags |
| `DELETE` | `/api/tasks/{task_id}` | Exclui tarefa e suas subtarefas (`CASCADE`) |
| `POST` | `/api/tasks/reorder` | Persiste nova coluna e ordem dos cards após Drag-and-Drop |
| `POST` | `/api/tasks/{task_id}/subtasks` | Adiciona subtarefa manual a uma tarefa existente |
| `POST` | `/api/tasks/{task_id}/subtasks/reorder` | Persiste nova ordem das subtarefas dentro do card |
| `PATCH` | `/api/subtasks/{subtask_id}` | Edita texto/tempo ou conclui/desmarca subtarefa (atualiza XP, streak, badges e status da tarefa) |
| `DELETE` | `/api/subtasks/{subtask_id}` | Exclui subtarefa individual e recalcula status da tarefa pai |

### Inteligência Artificial & Modo Foco
| Método | Endpoint | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/ai/breakdown` | Desmembra objetivo em subtarefas + Quick Win ou devolve perguntas de clarificação (`503` em indisponibilidade) |
| `POST` | `/api/tasks/{task_id}/rebuild` | Reestrutura plano via IA preservando concluídas (`preserve_completed=True`) |
| `POST` | `/api/ai/test-connection` | Testa conectividade e latência do provedor/chave configurados |
| `GET` | `/api/focus/recommendation` | Recomenda a próxima subtarefa ideal para iniciar o Pomodoro |
| `POST` | `/api/focus/complete/{subtask_id}` | Conclui subtarefa via Modo Foco aplicando bônus de **`+15% XP`** e registrando sessão de foco |
