from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from dotenv import load_dotenv

from database import init_db, async_session
from models import User
from sqlalchemy.future import select

load_dotenv()

app = FastAPI(title="Tasktion API")

# Configurar CORS para o Frontend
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
    
    # Criar um usuário default se não existir
    async with async_session() as session:
        result = await session.execute(select(User).limit(1))
        user = result.scalars().first()
        if not user:
            print("Usuário padrão não encontrado. Criando usuário id=1...")
            new_user = User(
                level=1, 
                xp=0, 
                required_xp=150, 
                streak=0, 
                record=0, 
                today_xp=0, 
                today_tasks=0, 
                total_tasks_to_do_today=0
            )
            session.add(new_user)
            await session.commit()
            print("Usuário criado com sucesso!")

class TaskRequest(BaseModel):
    task_text: str

@app.get("/")
async def root():
    return {"message": "Tasktion API is running!"}

@app.post("/api/breakdown")
async def breakdown_task(request: TaskRequest):
    # Endpoint temporário para futura integração com a IA
    return {
        "original_task": request.task_text,
        "status": "success",
        "subtasks": [
            {"id": 1, "title": "Passo 1 (Mock)", "completed": False},
            {"id": 2, "title": "Passo 2 (Mock)", "completed": False}
        ]
    }
