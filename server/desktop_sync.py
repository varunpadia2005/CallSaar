"""Link a finished local recording to its destination without a browser upload."""
import ctypes
import hashlib
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import time
import wave
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("CALLSAAR_DATA_DIR") or ROOT / ".callsaar").resolve()
FOLDER = DATA / "desktop-inbox"
DATABASE = DATA / "library.sqlite"


def connection():
    return sqlite3.connect(DATABASE.as_uri() + "?mode=rw", uri=True, timeout=5)


def destination():
    """Never guess between accounts or access browser session secrets."""
    if not DATABASE.is_file():
        return None
    try:
        with closing(connection()) as db:
            now = int(time.time()*1000)
            owner = os.getenv("CALLSAAR_OWNER")
            if owner:
                return db.execute(
                    "SELECT u.id,u.name FROM users u JOIN sessions s ON s.owner=u.id "
                    "WHERE u.id=? AND s.expires>? LIMIT 1", (owner, now)
                ).fetchone()
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='desktop_link'").fetchone():
                selected = db.execute(
                    "SELECT u.id,u.name FROM desktop_link d JOIN sessions s ON s.token=d.session "
                    "JOIN users u ON s.owner=u.id WHERE s.expires>?", (now,)
                ).fetchone()
                if selected:
                    return selected
            users = db.execute(
                "SELECT DISTINCT u.id,u.name FROM users u JOIN sessions s "
                "ON s.owner=u.id WHERE s.expires>? LIMIT 2",
                (int(time.time()*1000),),
            ).fetchall()
            return users[0] if len(users) == 1 else None
    except sqlite3.Error:
        return None


def register(path, owner):
    path = path.resolve(strict=True)
    if path.parent != FOLDER or path.suffix.lower() != ".wav":
        raise ValueError("Invalid desktop recording")
    with wave.open(str(path), "rb") as wav:
        if not wav.getnframes():
            raise ValueError("Empty recording")
    relative = str(path.relative_to(DATA))
    key = hashlib.sha256(("desktop:" + relative).encode()).hexdigest()
    revision = secrets.token_hex(32)
    info = path.stat()
    with closing(connection()) as db, db:
        db.execute("PRAGMA foreign_keys=ON")
        cursor = db.execute(
            "INSERT INTO recordings(id,owner,name,mime,size,created) "
            "VALUES(?,?,?,'audio/wav',?,?) ON CONFLICT(id) DO NOTHING",
            (key, owner, path.name, info.st_size, int(info.st_mtime*1000)),
        )
        if not cursor.rowcount:
            return None
        db.execute(
            "INSERT INTO local_audio(id,relative,state,revision) VALUES(?,?,'pending',?)",
            (key, relative, revision),
        )
    return key, revision


def link(path, owner):
    job = register(path, owner)
    if job:
        try:
            subprocess.Popen(
                ["node", "server/desktop-transcribe.mjs", *job], cwd=ROOT,
                env={**os.environ, "CALLSAAR_DATA_DIR": str(DATA)},
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
        except OSError:
            with closing(connection()) as db, db:
                db.execute("UPDATE local_audio SET state='failed' WHERE id=? AND revision=?", job)


def finish_existing(filename):
    """One-time handoff for a WAV already open in the pre-linking recorder."""
    path = (FOLDER / filename).resolve(strict=True)
    if path.parent != FOLDER or not path.name.startswith("CallSaar-"):
        raise ValueError("Expected a local recorder WAV")
    account = destination()
    if not account:
        raise RuntimeError("No unique signed-in account")
    # Python's WAV writer patches its header during recording. Wait for the
    # Windows write handle to close rather than guessing from a quiet interval.
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateFileW.restype = ctypes.c_void_p
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    print("Waiting for recorder close", flush=True)
    while True:
        handle = kernel.CreateFileW(str(path), 0x80000000, 1, None, 3, 0, None)
        if handle != ctypes.c_void_p(-1).value:
            kernel.CloseHandle(handle)
            break
        if ctypes.get_last_error() != 32:
            raise ctypes.WinError(ctypes.get_last_error())
        time.sleep(1)
    link(path, account[0])
    print("Linked recording", flush=True)


if __name__ == "__main__":
    finish_existing(sys.argv[1])
