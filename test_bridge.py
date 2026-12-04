"""Unit tests for SignBridge AI backend modules."""

import sys
import unittest
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parent
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from sign_translator import (  # noqa: E402
    normalize_lang,
    polish_sign_tokens,
    text_to_sign_gloss,
    translate_text,
)
from speech_to_text import process_spoken_text, speech_to_text_status  # noqa: E402


class TestSignBridgeBackend(unittest.TestCase):
    def test_normalize_lang(self):
        self.assertEqual(normalize_lang("te-IN"), "te")
        self.assertEqual(normalize_lang("hi-IN"), "hi")
        self.assertEqual(normalize_lang("unknown-XX"), "en")

    def test_offline_phrasebook_translation(self):
        res_te = translate_text("Hello", source_lang="en-IN", target_lang="te-IN")
        self.assertEqual(res_te["translated"], "నమస్కారం")
        self.assertEqual(res_te["provider"], "offline-phrasebook")

        res_hi = translate_text("Water", source_lang="en", target_lang="hi")
        self.assertEqual(res_hi["translated"], "मुझे पानी चाहिए")

    def test_text_to_sign_gloss(self):
        gloss = text_to_sign_gloss("Hello, I need water please!")
        self.assertEqual(gloss, ["HELLO", "ME", "NEED", "WATER", "PLEASE"])

    def test_polish_sign_tokens(self):
        res = polish_sign_tokens(["HELP"], target_lang="te-IN")
        self.assertEqual(res["english"], "Please help me.")
        self.assertEqual(res["translated"], "దయచేసి నాకు సహాయం చేయండి")

    def test_speech_to_text_pipeline(self):
        status = speech_to_text_status()
        self.assertEqual(status["status"], "Ready")
        out = process_spoken_text("Thank you", source_lang="en-IN", deaf_lang="hi-IN")
        self.assertEqual(out["caption"], "धन्यवाद")
        self.assertEqual(out["gloss"], ["THANK YOU"])


if __name__ == "__main__":
    unittest.main()
