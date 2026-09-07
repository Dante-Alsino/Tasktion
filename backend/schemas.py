from pydantic import BaseModel
from typing import List, Optional

# Schemas para Subtask
class SubtaskBase(BaseModel):
    text: str
    xp_reward: int = 10
    completed: bool = False

class SubtaskCreate(SubtaskBase):
    pass

class SubtaskResponse(SubtaskBase):
    id: int
    task_id: str
    
    class Config:
        from_attributes = True

class SubtaskUpdate(BaseModel):
    completed: bool

# Schemas para Task
class TaskBase(BaseModel):
    title: str
    description: Optional[str] = None
    difficulty: str = "Médio"
    status: str = "A Fazer"

class TaskCreate(TaskBase):
    id: str

class TaskResponse(TaskBase):
    id: str
    subtasks: List[SubtaskResponse] = []
    
    class Config:
        from_attributes = True

class TaskUpdate(BaseModel):
    status: str

# Schema para User
class UserResponse(BaseModel):
    id: int
    level: int
    xp: int
    required_xp: int
    streak: int
    record: int
    today_xp: int
    today_tasks: int
    total_tasks_to_do_today: int

    class Config:
        from_attributes = True
