from sqlalchemy import Column, Integer, String, Boolean, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    level = Column(Integer, default=1)
    xp = Column(Integer, default=0)
    required_xp = Column(Integer, default=150)
    streak = Column(Integer, default=0)
    record = Column(Integer, default=0)
    today_xp = Column(Integer, default=0)
    today_tasks = Column(Integer, default=0)
    total_tasks_to_do_today = Column(Integer, default=0)


class Task(Base):
    __tablename__ = "tasks"
    
    id = Column(String, primary_key=True, index=True)  # ex: TSK-123
    title = Column(String, index=True)
    description = Column(String, nullable=True)
    difficulty = Column(String, default="Médio") # Fácil, Médio, Demorado
    status = Column(String, default="A Fazer") # A Fazer, Em Andamento, Concluído
    
    subtasks = relationship("Subtask", back_populates="task", cascade="all, delete-orphan")


class Subtask(Base):
    __tablename__ = "subtasks"
    
    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(String, ForeignKey("tasks.id"))
    text = Column(String)
    xp_reward = Column(Integer, default=10)
    completed = Column(Boolean, default=False)
    
    task = relationship("Task", back_populates="subtasks")
