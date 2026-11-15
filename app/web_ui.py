from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

WEB_DIR = Path(__file__).resolve().parent / "web"


def register_web_ui(app: FastAPI) -> None:
    @app.get("/ui", response_class=FileResponse, include_in_schema=False)
    def job_intelligence_ui() -> FileResponse:
        return FileResponse(
            WEB_DIR / "index.html",
            media_type="text/html",
            headers={
                "Cache-Control": "no-store",
                "Content-Security-Policy": (
                    "default-src 'none'; script-src 'self'; style-src 'self'; "
                    "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
                ),
            },
        )

    app.mount("/ui/assets", StaticFiles(directory=WEB_DIR / "assets"), name="job-ui-assets")