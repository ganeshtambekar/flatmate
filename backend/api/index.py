import sys
import traceback
from pathlib import Path

BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

try:
    from app.main import app  # noqa: E402, F401
except Exception as exc:
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    _err_msg = f"{type(exc).__name__}: {exc}"
    _tb = traceback.format_exc(limit=6)
    app = FastAPI(title="FlatMate Diagnostic Fallback")

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])
    def diagnostic_fallback(path: str = ""):
        return JSONResponse(
            status_code=500,
            content={
                "status": "startup_import_error",
                "error": _err_msg,
                "traceback_tail": _tb.splitlines()[-6:],
            },
        )
