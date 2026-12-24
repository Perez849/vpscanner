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


# NYSE, calendario oficial de días sin sesión. Las medias sesiones sí cuentan.
HOLIDAYS = set((
    "2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25 "
    "2027-01-01 2027-01-18 2027-02-15 2027-03-26 2027-05-31 2027-06-18 2027-07-05 2027-09-06 2027-11-25 2027-12-24 "
    "2028-01-17 2028-02-21 2028-04-14 2028-05-29 2028-06-19 2028-07-04 2028-09-04 2028-11-23 2028-12-25"
).split())


def missed_sessions(last, today):
    first = datetime.fromisoformat(last).date()
    if not 0 <= (today-first).days <= 10:
        raise ValueError("Distancia al último cierre fuera del margen de recuperación")
    return [d.isoformat() for i in range(1, (today-first).days)
            if (d := first+timedelta(days=i)).weekday() < 5 and d.isoformat() not in HOLIDAYS]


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
                if due.hour == 8 or due.date().isoformat() not in HOLIDAYS or data.get("stage") != "Último cierre":
                    raise RuntimeError("La edición no coincide con la franja solicitada")
                print("NYSE sin sesión por festivo. Se conserva el último cierre.")
        message = f"Datos de {data['stamp']} · {data['stage']} · sesión {data['date']}"
    else:
        due = due_at(now)
        # Recuperación excepcional autorizada para este despliegue. Nunca retrofechar.
        if (not due and os.getenv("GITHUB_EVENT_NAME") == "push"
                and os.getenv("GITHUB_REF") == "refs/heads/main"
                and now.date().isoformat() == "2026-12-24" and 11 <= now.hour < 15
                and data.get("plan", {}).get("days", [None])[-1] == "2026-12-22"
                and os.getenv("GITHUB_EVENT_PATH")):
            event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
            if (event.get("head_commit") or {}).get("message", "").strip() == "Saints: cartera continua y recuperación autorizada del 24 de diciembre":
                due = now.replace(hour=8, minute=17, second=0, microsecond=0)
        manual = os.getenv("GITHUB_EVENT_NAME") == "workflow_dispatch"
        holiday = bool(due and due.hour != 8 and due.date().isoformat() in HOLIDAYS)
        skip = not manual and (not due or holiday or published(data, due, now))
        reason = "Ejecución manual" if manual else "Fuera de franja" if not due else "Festivo NYSE" if holiday else "Ya publicada" if skip else "Generar"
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
