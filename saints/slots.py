"""Franjas de publicación. GitHub despierta en UTC y Madrid decide la edición."""
import json
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

MAD = ZoneInfo("Europe/Madrid")
SLOTS = {8: "Morning", 16: "Intradiario", 23: "Al cierre"}
ROOT = Path(__file__).parent


def due_at(now):
    now = now.astimezone(MAD)
    for offset in (0, 1):
        for hour in reversed(SLOTS):
            due = (now - timedelta(days=offset)).replace(hour=hour, minute=17, second=0, microsecond=0)
            if due.weekday() < 5 and due <= now < due + timedelta(hours=3):
                return due
    return None


def published(data, due, now):
    if not due:
        return False
    day = due.date().isoformat()
    for b in reversed(data.get("briefs", [])):
        if b.get("label") != SLOTS[due.hour]:
            continue
        if not due <= datetime.fromisoformat(b["stamp"]) <= now:
            continue
        if due.hour != 8 and b.get("session") != day:
            continue
        if due.hour == 23:
            snap = data.get("plan", {}).get("confirmed", {}).get(day, {})
            if not (snap.get("Selector") and snap.get("Adaptativo") and snap.get("Tendencia")):
                continue
        return True
    return False


def main():
    now = datetime.now(MAD)
    data = json.loads((ROOT / "latest.json").read_text())
    if "--verify" in sys.argv:
        expected = os.getenv("SAINTS_DUE")
        if expected:
            due = datetime.fromisoformat(expected)
            if not published(data, due, now):
                if data.get("stage") != "Último cierre":
                    raise RuntimeError("La edición no coincide con la franja solicitada")
                print("::warning::Sin sesión estadounidense nueva. Posible festivo o datos pendientes.")
        message = f"Datos de {data['stamp']} · {data['stage']} · sesión {data['date']}"
    else:
        due = due_at(now)
        manual = os.getenv("GITHUB_EVENT_NAME") == "workflow_dispatch"
        skip = not manual and (not due or published(data, due, now))
        reason = "Ejecución manual" if manual else "Fuera de franja" if not due else "Ya publicada" if skip else "Generar"
        slot = f"{SLOTS[due.hour]} del {due.date()} a las {due:%H:%M}" if due else "Sin franja"
        message = f"{slot} · {reason} · Madrid {now:%Y-%m-%d %H:%M} · {os.getenv('GITHUB_EVENT_NAME')}"
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print(f"skip={str(skip).lower()}", file=out)
            print("due=" + (due.isoformat() if due and not manual else ""), file=out)
    print(message)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
        print(message, file=out)


if __name__ == "__main__":
    main()
