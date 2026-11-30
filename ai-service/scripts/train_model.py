"""Point d'entrée en ligne de commande de l'entraînement."""

import sys

from app.ml.train import train_and_evaluate


def main() -> None:
    """Lance l'entraînement complet et son rapport récapitulatif."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    train_and_evaluate()


if __name__ == "__main__":
    main()
