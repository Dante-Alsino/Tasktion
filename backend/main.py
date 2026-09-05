from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Tasktion API")

# Configurar CORS para o Frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Na produção, especificar a URL do frontend
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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
