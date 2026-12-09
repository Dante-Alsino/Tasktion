# 🚀 Tasktion (Aura Tasks)

**Visão Geral:** Uma aplicação web voltada à produtividade que combate a paralisia por análise. O sistema utiliza Inteligência Artificial para ler tarefas complexas, desmembrá-las em passos menores e acionáveis, categorizar a dificuldade e aplicar conceitos de gamificação (XP e níveis). O foco da arquitetura é a autonomia do usuário, a resiliência do sistema e uma interface limpa em formato Kanban que não sobrecarrega visualmente.

---

## 🛠️ Stack Tecnológica

- **Backend:** Python 3.11 + FastAPI + SQLAlchemy (Assíncrono com `asyncpg`) + Pydantic v2
- **Banco de Dados:** PostgreSQL 15
- **Integração de IA:** Groq SDK (`AsyncGroq` com saída estruturada em JSON)
- **Frontend:** React 19 + Vite 8 + Tailwind CSS 3
- **Infraestrutura:** Docker e Docker Compose

---

## ⚙️ Como Colocar o Projeto para Rodar

Você pode executar o projeto de duas maneiras: **via Docker Compose** (recomendado, sobe banco, backend e frontend juntos) ou **manualmente na máquina local**.

### 1. Pré-requisitos

- **Opção A (Com Docker — Recomendado):**
  - [Docker](https://docs.docker.com/get-docker/) e **Docker Compose** instalados e em execução.
- **Opção B (Execução Local Manual):**
  - [Python 3.11+](https://www.python.org/downloads/)
  - [Node.js 20+](https://nodejs.org/) e `npm`
  - [PostgreSQL 15+](https://www.postgresql.org/download/) rodando localmente
- **Chave de API da IA:**
  - Crie uma conta gratuita e gere uma chave de API no painel da **Groq**: [https://console.groq.com/keys](https://console.groq.com/keys)

---

### 2. Configurar Variáveis de Ambiente

Na raiz do projeto, crie um arquivo `.env` a partir do modelo `.env.example`:

**No Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**No Linux / macOS (Bash):**
```bash
cp .env.example .env
```

Abra o arquivo `.env` gerado e preencha a sua chave `IA_API_KEY`:

```env
# Configurações do Banco de Dados
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=tasktion

# Chave de API para IA (Groq)
IA_API_KEY=gsk_sua_chave_real_da_groq_aqui
```

---

### 3. Opção A — Rodando com Docker Compose (Recomendado)

Com o Docker aberto e o arquivo `.env` configurado na raiz do projeto, execute:

```bash
# Construir as imagens e subir todos os serviços (Banco, Backend e Frontend)
docker compose up --build
```

Se preferir rodar em segundo plano (*detached mode*):

```bash
docker compose up -d --build
```

#### 🌐 Acessando a Aplicação

Assim que os containers iniciarem, os serviços estarão disponíveis nos seguintes endereços:

| Serviço | URL / Porta | Descrição |
| :--- | :--- | :--- |
| **Frontend (Web)** | [http://localhost:5173](http://localhost:5173) | Interface principal do quadro Kanban |
| **Backend (API)** | [http://localhost:8000](http://localhost:8000) | Healthcheck da API FastAPI |
| **Swagger UI (Docs)** | [http://localhost:8000/docs](http://localhost:8000/docs) | Documentação interativa para testar endpoints |
| **PostgreSQL** | `localhost:5432` | Banco de dados relacional |

#### 🧰 Comandos Úteis do Docker Compose

```bash
# Acompanhar os logs em tempo real (caso tenha subido com -d)
docker compose logs -f

# Acompanhar logs apenas do backend
docker compose logs -f backend

# Parar os containers mantendo os dados salvos no banco
docker compose down

# Parar os containers e APAGAR os dados do banco (reset completo)
docker compose down -v

# Reiniciar um serviço específico
docker compose restart backend
```

> **Dica (Primeiro Boot):** Na primeira execução, o PostgreSQL pode levar alguns segundos inicializando o volume de dados antes de aceitar conexões. Caso o container `tasktion_backend` tente conectar antes do banco ficar pronto, o Docker irá reiniciá-lo automaticamente (`restart: always`) em seguida.

---

### 4. Opção B — Rodando Localmente (Sem Docker)

Caso queira rodar os serviços diretamente no seu sistema operacional:

#### Passo 1: Preparar o Banco PostgreSQL
Certifique-se de que o PostgreSQL está rodando localmente na porta `5432` e crie o banco de dados `tasktion`:

```sql
CREATE DATABASE tasktion;
```

#### Passo 2: Subir o Backend (FastAPI)

Abra um terminal na pasta `backend`:

**No Windows (PowerShell):**
```powershell
cd backend

# Criar e ativar ambiente virtual Python
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Instalar dependências
pip install -r requirements.txt

# Definir variáveis de ambiente da sessão (apontando para localhost)
$env:DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/tasktion"
$env:IA_API_KEY="gsk_sua_chave_real_da_groq_aqui"

# Iniciar servidor FastAPI com hot-reload
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

**No Linux / macOS (Bash):**
```bash
cd backend

# Criar e ativar ambiente virtual Python
python3 -m venv .venv
source .venv/bin/activate

# Instalar dependências
pip install -r requirements.txt

# Exportar variáveis de ambiente (apontando para localhost)
export DATABASE_URL="postgresql+asyncpg://postgres:postgres@localhost:5432/tasktion"
export IA_API_KEY="gsk_sua_chave_real_da_groq_aqui"

# Iniciar servidor FastAPI com hot-reload
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

#### Passo 3: Subir o Frontend (React + Vite)

Abra um **segundo terminal** na pasta `frontend`:

```bash
cd frontend

# Instalar pacotes Node
npm install

# Iniciar servidor de desenvolvimento Vite (http://localhost:5173)
npm run dev
```

Outros comandos disponíveis no frontend (`frontend/package.json`):
- `npm run build` — Gera o bundle otimizado de produção na pasta `dist/`.
- `npm run preview` — Serve localmente o build gerado para conferência.
- `npm run lint` — Executa análise estática de código com `oxlint`.

---

## 📁 Estrutura do Projeto

```text
Tasktion/
├── .env.example              # Modelo de variáveis de ambiente
├── docker-compose.yml        # Orquestração dos containers (db, backend, frontend)
├── backend/
│   ├── Dockerfile            # Imagem Docker da API Python
│   ├── requirements.txt      # Dependências Python (FastAPI, SQLAlchemy, Groq...)
│   ├── database.py           # Configuração do engine assíncrono e sessão do banco
│   ├── models.py             # Modelos ORM (User, Task, Subtask)
│   ├── schemas.py            # Schemas Pydantic de entrada e saída
│   └── main.py               # Rotas REST, motor de gamificação e integração com IA
└── frontend/
    ├── Dockerfile            # Imagem Docker do servidor Vite
    ├── package.json          # Dependências e scripts NPM
    ├── tailwind.config.js    # Design tokens, paleta dark mode e tipografia
    └── src/
        ├── App.jsx           # Estado principal, integração com API e colunas Kanban
        └── components/       # Header, Sidebar, GamificationBar e Cards de Tarefas/IA
```

---

## 🔌 Principais Endpoints da API

- `GET /api/user` — Retorna nível, XP atual, XP necessário e estatísticas do usuário.
- `GET /api/tasks` — Lista todas as tarefas principais com suas respectivas subtarefas.
- `POST /api/breakdown` — Envia um objetivo em texto livre para a IA desmembrar em subtarefas (ou retornar perguntas de clarificação).
- `POST /api/tasks/{task_id}/rebuild` — Reestrutura o plano de subtarefas via IA com base no feedback do usuário.
- `POST /api/tasks/{task_id}/subtasks` — Adiciona manualmente um novo passo a uma tarefa existente.
- `PATCH /api/subtasks/{subtask_id}` — Marca/desmarca uma subtarefa, atualiza o XP/nível do usuário e recalcula o status da tarefa pai.
- `PATCH /api/tasks/{task_id}` — Atualiza manualmente o status de uma tarefa pai.
- `DELETE /api/tasks/{task_id}` — Exclui uma tarefa e todas as suas subtarefas.

---

## 📋 Núcleo do Projeto & Requisitos de Arquitetura

### Requisitos Funcionais

- **Entrada de Tarefas e Prazos (Input):** Inserção de tarefa principal em texto livre (ex: *"Organizar a festa de aniversário"*) e, opcionalmente, definição de Data de Vencimento.
- **Processamento por IA (Desmembramento):** Envio da tarefa para a IA retornar automaticamente subtarefas menores e estruturadas.
- **Categorização Automática:** Classificação de esforço/dificuldade em `Fácil`, `Médio` ou `Demorado`.
- **Quadro Kanban Hierárquico:**
  - Colunas (`A Fazer`, `Em Andamento`, `Concluído`) exibindo os Cards Pai com suas subtarefas contidas em formato de checklist.
  - Barra de progresso visual por card preenchida conforme as subtarefas são concluídas.
- **Controle Manual (CRUD / Plano B):** Autonomia para adicionar passos manualmente, excluir tarefas e gerenciar o plano.
- **Sistema de Esclarecimento (Feedback Loop):** Se a tarefa inserida for muito vaga (ex: *"Estudar"*), a IA devolve perguntas de contexto antes de gerar o checklist.
- **Correção de Rota (Reestruturação):** Opção *"Reestruturar"* permitindo explicar à IA o que ajustar para gerar um novo plano.
- **Gamificação:** Concessão de XP e progressão de nível conforme conclusão de subtarefas, ponderada pela dificuldade.

### Requisitos Não Funcionais

- **Comunicação Assíncrona:** Chamadas à IA e ao PostgreSQL puramente assíncronas (`async`/`await`).
- **Segurança de Chaves:** Chave da API de IA mantida estritamente no backend via `.env`.
- **Infraestrutura Portátil:** Ambiente padronizado via Docker Compose.

---

## 🔄 Fluxos Principais de Ação (User Journeys)

### Fluxo Direto (Caminho Feliz)
1. O usuário digita *"Limpar a casa para visita"*.
2. O FastAPI aciona a IA de forma assíncrona e recebe de 3 a 5 subtarefas com recompensas de XP.
3. O frontend renderiza o card na coluna **A Fazer**.
4. Ao marcar a primeira subtarefa, a barra de progresso avança, o usuário ganha XP e o card move-se automaticamente para **Em Andamento**.
5. Ao concluir todas as subtarefas, o card move-se automaticamente para **Concluído**.

### Fluxo de Ambiguidade
1. O usuário digita *"Estudar"*.
2. A IA detecta falta de contexto e retorna perguntas de clarificação.
3. O frontend exibe o card **Refinamento de Contexto IA** para o usuário responder aos detalhes.
4. Com o contexto enriquecido, a IA gera o checklist acionável.
