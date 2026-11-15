import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.web_ui import register_web_ui


class TestWebUI(unittest.TestCase):
    def setUp(self) -> None:
        app = FastAPI()

        @app.get("/health")
        def health() -> dict[str, str]:
            return {"status": "ok"}

        register_web_ui(app)
        self.client = self.enterContext(TestClient(app))

    def test_ui_page(self) -> None:
        page = self.client.get("/ui")
        self.assertEqual(page.status_code, 200)
        self.assertIn("text/html", page.headers["content-type"])
        self.assertIn('id="job-description"', page.text)
        self.assertIn("/ui/assets/app.js", page.text)
        self.assertIn("/ui/assets/styles.css", page.text)
        self.assertIn("form-action 'none'", page.headers["content-security-policy"])

    def test_assets(self) -> None:
        for filename, content_type in (("styles.css", "text/css"), ("app.js", "javascript")):
            with self.subTest(filename=filename):
                asset = self.client.get(f"/ui/assets/{filename}")
                self.assertEqual(asset.status_code, 200)
                self.assertIn(content_type, asset.headers["content-type"])
        self.assertEqual(self.client.get("/ui/assets/missing.js").status_code, 404)

    def test_existing_routes_and_openapi(self) -> None:
        self.assertEqual(self.client.get("/health").json(), {"status": "ok"})
        self.assertEqual(self.client.get("/docs").status_code, 200)
        paths = self.client.get("/openapi.json").json()["paths"]
        self.assertIn("/health", paths)
        self.assertNotIn("/ui", paths)

    def test_saved_jobs_scripts(self) -> None:
        page = self.client.get("/ui")
        self.assertEqual(page.status_code, 200)
        self.assertIn('id="saved-select"', page.text)
        self.assertIn('id="open-saved"', page.text)
        scripts = [f'/ui/assets/{name}.js' for name in ('app', 'poc', 'saved')]
        positions = [page.text.index(f'<script src="{path}" defer>') for path in scripts]
        self.assertEqual(positions, sorted(positions))
        for path in scripts:
            with self.subTest(path=path):
                asset = self.client.get(path)
                self.assertEqual(asset.status_code, 200)
                self.assertIn("javascript", asset.headers["content-type"])