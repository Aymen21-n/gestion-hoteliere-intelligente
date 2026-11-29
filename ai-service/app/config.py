"""Configuration du service."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Paramètres du service et chemins des artefacts."""

    data_path: Path = Path(__file__).resolve().parents[1] / "data" / "hotel_bookings.xlsx"
    models_dir: Path = Path(__file__).resolve().parents[1] / "models"
    random_seed: int = 42

    model_config = SettingsConfigDict(env_prefix="AI_SERVICE_", env_file=".env")


settings = Settings()
