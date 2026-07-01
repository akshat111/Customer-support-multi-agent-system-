import os
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

class Settings(BaseSettings):
    """
    Application settings loaded from environment variables and .env file.
    Provides validation and default values for both backend server and LLM clients.
    """
    
    # LLM Provider Configuration ('groq' or 'gemini')
    LLM_PROVIDER: str = Field(default="groq", description="The LLM provider to use: 'groq' or 'gemini'")
    
    # Groq Configuration
    GROQ_API_KEY: Optional[str] = Field(default=None, description="API Key for Groq Cloud")
    GROQ_MODEL: str = Field(default="llama-3.3-70b-versatile", description="Groq model identifier")
    
    # Gemini Configuration
    GEMINI_API_KEY: Optional[str] = Field(default=None, description="API Key for Google Gemini")
    GEMINI_MODEL: str = Field(default="gemini-1.5-flash", description="Gemini model identifier")
    
    # FastAPI Server Configuration
    HOST: str = Field(default="0.0.0.0", description="IP address to bind the server")
    PORT: int = Field(default=8000, description="Port to listen for incoming requests")
    
    # Enable reading from .env file
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(__file__), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

# Instantiate settings singleton
settings = Settings()
