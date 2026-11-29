"""Points d'entrée HTTP du service."""

from fastapi import FastAPI

app = FastAPI(title="Service de prédiction des annulations")


@app.get("/health")
def health() -> dict[str, str]:
    """Indique que le service est disponible."""
    return {"status": "ok"}
