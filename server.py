"""
AI Communication Bridge (SignBridge AI) - Local Web & AI API Server
Serves the frontend website on http://localhost:8000 and exposes JSON APIs
for mother-tongue translation, sign gloss polishing, and speech-to-gloss.
"""

import json
import os
import sys
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

SERVICE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SERVICE_DIR.parent
FRONTEND_DIR = PROJECT_ROOT / "frontend"

if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from sign_translator import (  # noqa: E402
    OFFLINE_PHRASES,
    SUPPORTED_LANGUAGES,
    polish_sign_tokens,
    translate_text,
)
from speech_to_text import process_spoken_text, transcribe_audio_base64  # noqa: E402


class BridgeRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        super().end_headers()

    def _send_json(self, payload: Dict[str, Any], status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._send_json(
                {
                    "ok": True,
                    "service": "SignBridge AI Backend",
                    "geminiConfigured": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
                    "languages": SUPPORTED_LANGUAGES,
                }
            )
            return
        if self.path == "/api/phrasebook":
            self._send_json({"phrases": OFFLINE_PHRASES, "languages": SUPPORTED_LANGUAGES})
            return
        super().do_GET()

    def do_POST(self) -> None:
        data = self._read_json()
        api_key = data.get("apiKey")

        if self.path == "/api/translate":
            result = translate_text(
                text=str(data.get("text", "")),
                source_lang=str(data.get("sourceLang", "en")),
                target_lang=str(data.get("targetLang", "en")),
                api_key=api_key,
            )
            self._send_json(result)
            return

        if self.path == "/api/polish-sign":
            tokens = data.get("tokens") or []
            if not isinstance(tokens, list):
                tokens = [str(tokens)]
            result = polish_sign_tokens(
                tokens=[str(t) for t in tokens],
                target_lang=str(data.get("targetLang", "en")),
                api_key=api_key,
            )
            self._send_json(result)
            return

        if self.path == "/api/speech-to-gloss":
            result = process_spoken_text(
                transcript=str(data.get("text", "")),
                source_lang=str(data.get("sourceLang", "en-IN")),
                deaf_lang=str(data.get("deafLang", "en-IN")),
                api_key=api_key,
            )
            self._send_json(result)
            return

        if self.path == "/api/speech-to-text":
            result = transcribe_audio_base64(
                audio_base64=str(data.get("audioBase64", "")),
                mime_type=str(data.get("mimeType", "audio/wav")),
                language=str(data.get("language", "en-IN")),
                api_key=api_key,
            )
            self._send_json(result)
            return

        self._send_json({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), BridgeRequestHandler)
    print(f"SignBridge AI running at http://localhost:{port}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down SignBridge AI server.")
        server.server_close()


if __name__ == "__main__":
    main()

