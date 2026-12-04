"""
AI Communication Bridge
Speech-to-Text & Sign Gloss Integration Module

Provides helper utilities to normalize spoken transcripts into
Sign Language Gloss tokens, translate between languages, and transcribe
WAV audio via Gemini when browser Web Speech API is unavailable/blocked.
"""

import base64
import os
from typing import Dict, List, Optional

try:
    import requests
except ImportError:  # pragma: no cover
    requests = None

from sign_translator import (
    SUPPORTED_LANGUAGES,
    normalize_lang,
    text_to_sign_gloss,
    translate_text,
)


def speech_to_text_status() -> Dict[str, object]:
    return {
        "module": "Speech-to-Text & Sign Gloss Engine",
        "project": "AI Communication Bridge",
        "status": "Ready",
        "supported_languages": list(SUPPORTED_LANGUAGES.keys()),
    }


def transcribe_audio_base64(
    audio_base64: str,
    mime_type: str = "audio/wav",
    language: str = "en-IN",
    api_key: Optional[str] = None,
) -> Dict[str, object]:
    """Transcribe base64-encoded microphone audio using Gemini multimodal API."""
    key = (api_key or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not audio_base64:
        return {"ok": False, "transcript": "", "error": "Empty audio payload"}
    if not key:
        return {
            "ok": False,
            "transcript": "",
            "error": "No Gemini API key configured. Add one in Settings to enable AI Mic Fallback.",
        }
    if requests is None:
        return {"ok": False, "transcript": "", "error": "requests library not installed"}

    lang_code = normalize_lang(language)
    lang_name = SUPPORTED_LANGUAGES[lang_code]["name"]
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={key}"
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": (
                            f"Transcribe the exact speech in this audio (expected language: {lang_name}). "
                            "Return ONLY the spoken words, nothing else. If silence, return empty string."
                        )
                    },
                    {
                        "inlineData": {
                            "mimeType": mime_type,
                            "data": audio_base64,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 200},
    }

    try:
        # Validate base64 cleanly before sending
        base64.b64decode(audio_base64, validate=False)
        resp = requests.post(url, json=payload, timeout=15)
        if resp.status_code != 200:
            return {
                "ok": False,
                "transcript": "",
                "error": f"Gemini API returned status {resp.status_code}",
            }
        data = resp.json()
        candidates = data.get("candidates") or []
        parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
        transcript = parts[0].get("text", "").strip() if parts else ""
        return {"ok": True, "transcript": transcript, "provider": "gemini-audio"}
    except Exception as exc:
        return {"ok": False, "transcript": "", "error": str(exc)}


def process_spoken_text(
    transcript: str,
    source_lang: str = "en-IN",
    deaf_lang: str = "en-IN",
    api_key: Optional[str] = None,
) -> Dict[str, object]:
    """Convert spoken text into translated caption + Sign Language gloss sequence."""
    english_equiv = translate_text(
        transcript, source_lang=source_lang, target_lang="en", api_key=api_key
    )["translated"]
    deaf_caption = translate_text(
        transcript, source_lang=source_lang, target_lang=deaf_lang, api_key=api_key
    )["translated"]
    gloss: List[str] = text_to_sign_gloss(english_equiv or transcript)
    return {
        "original": transcript,
        "english": english_equiv,
        "caption": deaf_caption,
        "gloss": gloss,
    }


if __name__ == "__main__":
    print(speech_to_text_status())
