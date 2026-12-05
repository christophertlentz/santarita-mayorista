import sys
from pathlib import Path

# Igual que en Lambda: la raíz del paquete es backend/auth
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
