"""Configuration du service."""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Paramètres du service et chemins des artefacts."""

    data_path: Path = Path(__file__).resolve().parents[1] / "data" / "hotel_bookings.xlsx"
    models_dir: Path = Path(__file__).resolve().parents[1] / "models"
    random_seed: int = Field(default=42, ge=0)
    risk_threshold: float = Field(default=0.05, gt=0, lt=1)
    n_simulations: int = Field(default=10_000, ge=1, le=100_000)
    max_extra: int = Field(default=20, ge=0)
    room_revenue: float = Field(default=100.0, ge=0)
    relocation_cost: float = Field(default=150.0, ge=0)

    model_config = SettingsConfigDict(env_prefix="AI_SERVICE_", env_file=".env")


settings = Settings()
