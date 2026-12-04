from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / '.env', extra='ignore')
    database_url: str
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = Field(default=60, ge=1, le=1440)
    ai_provider: Literal['demo', 'gemini'] = 'demo'
    gemini_api_key: str = ''
    gemini_model: str = ''
    ai_timeout_seconds: int = Field(default=90, ge=1, le=120)
    # Thinking tokens count toward this limit on thinking models, so keep headroom.
    gemini_max_output_tokens: int = Field(default=8192, ge=256, le=65536)
    # Gemini 3+ thinking depth. LOW keeps tutoring answers fast; an empty value uses the
    # model default. Models without thinkingLevel support fall back automatically.
    gemini_thinking_level: Literal['', 'MINIMAL', 'LOW', 'MEDIUM', 'HIGH'] = 'LOW'
    # Per-user AI calls per minute; bounds cost if a client loops or a user double-clicks.
    ai_requests_per_minute: int = Field(default=12, ge=1, le=120)

    @field_validator('gemini_api_key', 'gemini_model', mode='before')
    @classmethod
    def strip_copy_paste_whitespace(cls, value):
        # Render dashboard copy/paste often adds a trailing newline or space.
        return value.strip() if isinstance(value, str) else value

    @field_validator('gemini_model')
    @classmethod
    def bare_model_id(cls, value: str) -> str:
        # Accept both "gemini-…" and the API resource name "models/gemini-…".
        return value.removeprefix('models/')

    @field_validator('gemini_thinking_level', mode='before')
    @classmethod
    def upper_level(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @model_validator(mode='after')
    def valid_configuration(self):
        if 'REPLACE_WITH' in self.jwt_secret or 'CHANGE_ME' in self.database_url:
            raise ValueError('Run python scripts/setup_env.py before starting.')
        if not self.database_url.startswith(('postgresql://', 'postgres://')):
            raise ValueError('PostgreSQL DATABASE_URL is required.')
        if self.ai_provider == 'gemini' and (not self.gemini_api_key or not self.gemini_model):
            raise ValueError('Gemini requires GEMINI_API_KEY and GEMINI_MODEL.')
        return self
