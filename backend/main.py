from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from dotenv import load_dotenv

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from database import init_db, get_db, async_session
from models import User, Task, Subtask
import schemas

load_dotenv()

app = FastAPI(title="Tasktion API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def on_startup():
    print("Inicializando o Banco de Dados...")
    await init_db()
    
    async with async_session() as session:
        result = await session.execute(select(User).limit(1))
        user = result.scalars().first()
        if not user:
            print("Criando usuário padrão id=1...")
            new_user = User(
                level=1, xp=0, required_xp=150, streak=0, record=0, 
                today_xp=0, today_tasks=0, total_tasks_to_do_today=0
            )
            session.add(new_user)
            await session.commit()

@app.get("/")
async def root():
    return {"message": "Tasktion API is running!"}


# === ETAPA 2: Endpoints da API e Gamificação ===

@app.get("/api/user", response_model=schemas.UserResponse)
async def get_user(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).limit(1))
    user = result.scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")
    return user


@app.get("/api/tasks", response_model=list[schemas.TaskResponse])
async def get_tasks(db: AsyncSession = Depends(get_db)):
    # selectinload carrega as subtarefas na mesma query de forma eficiente
    result = await db.execute(select(Task).options(selectinload(Task.subtasks)))
    tasks = result.scalars().all()
    return tasks


@app.patch("/api/tasks/{task_id}", response_model=schemas.TaskResponse)
async def update_task_status(task_id: str, task_update: schemas.TaskUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Task).options(selectinload(Task.subtasks)).where(Task.id == task_id))
    task = result.scalars().first()
    
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
        
    task.status = task_update.status
    await db.commit()
    await db.refresh(task)
    return task


@app.patch("/api/subtasks/{subtask_id}")
async def toggle_subtask(subtask_id: int, update_data: schemas.SubtaskUpdate, db: AsyncSession = Depends(get_db)):
    # Buscar subtarefa
    result = await db.execute(select(Subtask).where(Subtask.id == subtask_id))
    subtask = result.scalars().first()
    
    if not subtask:
        raise HTTPException(status_code=404, detail="Subtarefa não encontrada")

    # Se o status já for o que estamos tentando atualizar, apenas retorna
    if subtask.completed == update_data.completed:
        return {"message": "Nenhuma alteração feita", "subtask_id": subtask.id}

    # Atualiza a subtarefa
    subtask.completed = update_data.completed
    
    # Motor de Gamificação
    user_result = await db.execute(select(User).limit(1))
    user = user_result.scalars().first()
    
    if user:
        if subtask.completed:
            # Ganha XP
            user.xp += subtask.xp_reward
            user.today_xp += subtask.xp_reward
            
            # Level UP
            while user.xp >= user.required_xp:
                user.xp -= user.required_xp
                user.level += 1
                user.required_xp = int(user.required_xp * 1.5) # Aumenta a dificuldade do próximo nível
        else:
            # Perde XP (Desmarcou a tarefa)
            user.xp -= subtask.xp_reward
            user.today_xp -= subtask.xp_reward
            if user.xp < 0:
                user.xp = 0
            if user.today_xp < 0:
                user.today_xp = 0

    await db.commit()
    
    # Atualizar o status da Tarefa Pai
    task_result = await db.execute(select(Task).options(selectinload(Task.subtasks)).where(Task.id == subtask.task_id))
    parent_task = task_result.scalars().first()
    
    if parent_task:
        all_completed = all(s.completed for s in parent_task.subtasks)
        any_completed = any(s.completed for s in parent_task.subtasks)
        
        new_status = "A Fazer"
        if all_completed:
            new_status = "Concluído"
        elif any_completed:
            new_status = "Em Andamento"
            
        parent_task.status = new_status
        await db.commit()
    return {"message": "Subtarefa e status atualizados!"}

# --- ETAPA 1 NOVA: CONTROLES MANUAIS ---

@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Task).where(Task.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
    
    await db.delete(task)
    await db.commit()
    return {"message": "Tarefa excluída com sucesso"}

class SubtaskManualRequest(BaseModel):
    text: str
    
@app.post("/api/tasks/{task_id}/subtasks", response_model=schemas.SubtaskResponse)
async def add_manual_subtask(task_id: str, request: SubtaskManualRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Task).where(Task.id == task_id))
    if not result.scalars().first():
        raise HTTPException(status_code=404, detail="Tarefa pai não encontrada")
        
    new_subtask = Subtask(
        task_id=task_id,
        text=request.text,
        xp_reward=10, # Passo manual fixado em 10 XP
        completed=False
    )
    
    db.add(new_subtask)
    await db.commit()
    await db.refresh(new_subtask)
    
    # Atualizar o status da Tarefa Pai (se todas estavam concluidas, agora não estão mais)
    task_result = await db.execute(select(Task).options(selectinload(Task.subtasks)).where(Task.id == task_id))
    parent_task = task_result.scalars().first()
    if parent_task:
        parent_task.status = "Em Andamento" if any(s.completed for s in parent_task.subtasks) else "A Fazer"
        await db.commit()
        
    return new_subtask

# --- ETAPA 3: IA ---

from groq import AsyncGroq
import json

# --- ETAPA 2 NOVA: AÇÕES AVANÇADAS (IA) ---

class RebuildRequest(BaseModel):
    feedback: str

from sqlalchemy import delete

@app.post("/api/tasks/{task_id}/rebuild")
async def rebuild_task(task_id: str, request: RebuildRequest, db: AsyncSession = Depends(get_db)):
    api_key = os.getenv("IA_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Chave da IA não configurada.")
        
    result = await db.execute(select(Task).where(Task.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
        
    client = AsyncGroq(api_key=api_key)
    
    prompt = f"""
Você é um gerente de projetos ultra-produtivo.
Você havia criado um plano para a tarefa: "{task.title}".
O usuário solicitou uma mudança no plano: "{request.feedback}".

REGRAS ESTritas:
1. Responda APENAS com um objeto JSON válido.
2. Divida a tarefa em 3 a 5 novas subtarefas baseadas no feedback, avalie a dificuldade geral e retorne no formato:
{{
    "status": "success",
    "difficulty": "Fácil",
    "subtasks": [
        {{ "text": "Novo passo", "xp_reward": 20 }}
    ]
}}
* Fácil: +20xp a +50xp total.
* Médio: +50xp a +90xp total.
* Demorado: +90xp a +150xp total.
"""
    try:
        response = await client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[{"role": "system", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.4
        )
        ia_data = json.loads(response.choices[0].message.content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro na IA: {str(e)}")
        
    if ia_data.get("status") == "success":
        # Delete old subtasks
        await db.execute(delete(Subtask).where(Subtask.task_id == task_id))
        
        # Update parent task
        task.difficulty = ia_data.get("difficulty", "Médio")
        task.status = "A Fazer" # Reset status since it's a new plan
        
        # Add new subtasks
        subtasks_list = [
            Subtask(task_id=task_id, text=sub["text"], xp_reward=sub["xp_reward"])
            for sub in ia_data.get("subtasks", [])
        ]
        db.add_all(subtasks_list)
        await db.commit()
        
        task_res = await db.execute(select(Task).options(selectinload(Task.subtasks)).where(Task.id == task_id))
        return {"status": "success", "task": task_res.scalars().first()}
        
    raise HTTPException(status_code=500, detail="Formato desconhecido retornado pela IA")


class TaskRequest(BaseModel):
    task_text: str

@app.post("/api/breakdown")
async def breakdown_task(request: TaskRequest, db: AsyncSession = Depends(get_db)):
    api_key = os.getenv("IA_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Chave da IA (IA_API_KEY) não configurada no servidor.")
        
    client = AsyncGroq(api_key=api_key)
    
    prompt = f"""
Você é um gerente de projetos ultra-produtivo que divide grandes objetivos em passos pequenos e acionáveis.
Analise a seguinte tarefa enviada pelo usuário: "{request.task_text}"

REGRAS ESTritas:
1. Responda APENAS com um objeto JSON válido. Nada mais.
2. Se a tarefa for muito vaga, não fizer sentido ou for muito curta para gerar um plano, retorne um pedido de clarificação no formato:
{{
    "status": "clarification_needed",
    "questions": ["Pergunta 1 para clarificar?", "Pergunta 2?"]
}}
3. Se a tarefa for clara, divida-a em 3 a 5 subtarefas lógicas, avalie a dificuldade geral e retorne no formato:
{{
    "status": "success",
    "difficulty": "Fácil",  // ou "Médio", "Demorado"
    "subtasks": [
        {{ "text": "Nome da subtarefa", "xp_reward": 20 }},
        {{ "text": "Outra subtarefa", "xp_reward": 30 }}
    ]
}}
* Fácil: +20xp total a +50xp total.
* Médio: +50xp total a +90xp total.
* Demorado: +90xp total a +150xp total.
Distribua a recompensa (xp_reward) entre as subtarefas de acordo.
"""
    try:
        response = await client.chat.completions.create(
            model="openai/gpt-oss-20b",
            messages=[{"role": "system", "content": prompt}],
            response_format={"type": "json_object"},
            temperature=0.3
        )
        
        ia_content = response.choices[0].message.content
        ia_data = json.loads(ia_content)
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro na IA: {str(e)}")
        
    if ia_data.get("status") == "clarification_needed":
        return ia_data
        
    if ia_data.get("status") == "success":
        import uuid
        new_task_id = f"TSK-{str(uuid.uuid4())[:4].upper()}"
        
        new_task = Task(
            id=new_task_id,
            title=request.task_text,
            description="Criado com Inteligência Artificial",
            difficulty=ia_data.get("difficulty", "Médio"),
            status="A Fazer"
        )
        db.add(new_task)
        
        subtasks_list = []
        for sub in ia_data.get("subtasks", []):
            subtasks_list.append(
                Subtask(task_id=new_task_id, text=sub["text"], xp_reward=sub["xp_reward"])
            )
            
        db.add_all(subtasks_list)
        await db.commit()
        
        result = await db.execute(select(Task).options(selectinload(Task.subtasks)).where(Task.id == new_task_id))
        saved_task = result.scalars().first()
        
        return {
            "status": "success",
            "task": saved_task
        }
        
    raise HTTPException(status_code=500, detail="A IA retornou um formato desconhecido.")
