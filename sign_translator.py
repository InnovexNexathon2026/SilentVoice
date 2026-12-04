"""
AI Communication Bridge - Sign & Mother-Tongue Translation Engine
Supports:
- Sign gloss to natural language polishing
- Spoken text to Sign Language Gloss decomposition
- Multi-language mother-tongue translation (built-in phrasebook + Gemini API + MyMemory fallback)
"""

import os
import re
from typing import Dict, List, Optional

try:
    import requests
except ImportError:  # pragma: no cover
    requests = None

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:  # pragma: no cover
    pass

SUPPORTED_LANGUAGES: Dict[str, Dict[str, str]] = {
    "en": {"name": "English", "bcp47": "en-IN", "native": "English"},
    "te": {"name": "Telugu", "bcp47": "te-IN", "native": "తెలుగు"},
    "hi": {"name": "Hindi", "bcp47": "hi-IN", "native": "हिन्दी"},
    "ta": {"name": "Tamil", "bcp47": "ta-IN", "native": "தமிழ்"},
    "kn": {"name": "Kannada", "bcp47": "kn-IN", "native": "ಕನ್ನಡ"},
    "ml": {"name": "Malayalam", "bcp47": "ml-IN", "native": "മലയാളം"},
    "mr": {"name": "Marathi", "bcp47": "mr-IN", "native": "मराठी"},
    "bn": {"name": "Bengali", "bcp47": "bn-IN", "native": "বাংলা"},
    "es": {"name": "Spanish", "bcp47": "es-ES", "native": "Español"},
    "fr": {"name": "French", "bcp47": "fr-FR", "native": "Français"},
    "ar": {"name": "Arabic", "bcp47": "ar-SA", "native": "العربية"},
}

OFFLINE_PHRASES: Dict[str, Dict[str, str]] = {
    "hello": {
        "te": "నమస్కారం",
        "hi": "नमस्ते",
        "ta": "வணக்கம்",
        "kn": "ನಮಸ್ಕಾರ",
        "ml": "നമസ്കാരം",
        "mr": "नमस्कार",
        "bn": "নমস্কার",
        "es": "Hola",
        "fr": "Bonjour",
        "ar": "مرحبا",
    },
    "thank you": {
        "te": "ధన్యవాదాలు",
        "hi": "धन्यवाद",
        "ta": "நன்றி",
        "kn": "ಧನ್ಯವಾದಗಳು",
        "ml": "നന്ദി",
        "mr": "धन्यवाद",
        "bn": "ধন্যবাদ",
        "es": "Gracias",
        "fr": "Merci",
        "ar": "شكرا لك",
    },
    "yes": {
        "te": "అవును",
        "hi": "हाँ",
        "ta": "ஆம்",
        "kn": "ಹೌದು",
        "ml": "അതെ",
        "mr": "हो",
        "bn": "হ্যাঁ",
        "es": "Sí",
        "fr": "Oui",
        "ar": "نعم",
    },
    "no": {
        "te": "కాదు",
        "hi": "नहीं",
        "ta": "இல்லை",
        "kn": "ಇಲ್ಲ",
        "ml": "ഇല്ല",
        "mr": "नाही",
        "bn": "না",
        "es": "No",
        "fr": "Non",
        "ar": "لا",
    },
    "help": {
        "te": "దయచేసి సహాయం చేయండి",
        "hi": "कृपया मदद करें",
        "ta": "தயவுசெய்து உதவுங்கள்",
        "kn": "ದಯವಿಟ್ಟು ಸಹಾಯ ಮಾಡಿ",
        "ml": "ദയവായി സഹായിക്കൂ",
        "mr": "कृपया मदत करा",
        "bn": "দয়া করে সাহায্য করুন",
        "es": "Por favor, ayuda",
        "fr": "Aidez-moi s'il vous plaît",
        "ar": "الرجاء المساعدة",
    },
    "please help me": {
        "te": "దయచేసి నాకు సహాయం చేయండి",
        "hi": "कृपया मेरी मदद करें",
        "ta": "தயவுசெய்து எனக்கு உதவுங்கள்",
        "kn": "ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ",
        "ml": "ദയവായി എന്നെ സഹായിക്കൂ",
        "mr": "कृपया मला मदत करा",
        "bn": "দয়া করে আমাকে সাহায্য করুন",
        "es": "Por favor ayúdame",
        "fr": "Aidez-moi s'il vous plaît",
        "ar": "من فضلك ساعدني",
    },
    "water": {
        "te": "నాకు నీరు కావాలి",
        "hi": "मुझे पानी चाहिए",
        "ta": "எனக்கு தண்ணீர் வேண்டும்",
        "kn": "ನನಗೆ ನೀರು ಬೇಕು",
        "ml": "എനിക്ക് വെള്ളം വേണം",
        "mr": "मला पाणी हवे आहे",
        "bn": "আমার জল দরকার",
        "es": "Necesito agua",
        "fr": "J'ai besoin d'eau",
        "ar": "أحتاج إلى ماء",
    },
    "food": {
        "te": "నాకు ఆహారం కావాలి",
        "hi": "मुझे खाना चाहिए",
        "ta": "எனக்கு உணவு வேண்டும்",
        "kn": "ನನಗೆ ಆಹಾರ ಬೇಕು",
        "ml": "എനിക്ക് ഭക്ഷണം വേണം",
        "mr": "मला जेवण हवे आहे",
        "bn": "আমার খাবার দরকার",
        "es": "Necesito comida",
        "fr": "J'ai besoin de nourriture",
        "ar": "أحتاج إلى طعام",
    },
    "doctor": {
        "te": "నాకు డాక్టర్ సహాయం కావాలి",
        "hi": "मुझे डॉक्टर की मदद चाहिए",
        "ta": "எனக்கு மருத்துவர் உதவி வேண்டும்",
        "kn": "ನನಗೆ ವೈದ್ಯರ ಸಹಾಯ ಬೇಕು",
        "ml": "എനിക്ക് ഡോക്ടറുടെ സഹായം വേണം",
        "mr": "मला डॉक्टरांची मदत हवी आहे",
        "bn": "আমার ডাক্তারের সাহায্য দরকার",
        "es": "Necesito un médico",
        "fr": "J'ai besoin d'un médecin",
        "ar": "أحتاج إلى طبيب",
    },
    "stop": {
        "te": "దయచేసి ఆగండి",
        "hi": "कृपया रुकें",
        "ta": "தயவுசெய்து நிறுத்துங்கள்",
        "kn": "ದಯವಿಟ್ಟು ನಿಲ್ಲಿ",
        "ml": "ദയവായി നിർത്തുക",
        "mr": "कृपया थांबा",
        "bn": "দয়া করে থামুন",
        "es": "Por favor, detente",
        "fr": "Arrêtez s'il vous plaît",
        "ar": "توقف من فضلك",
    },
    "okay": {
        "te": "సరే, బాగుంది",
        "hi": "ठीक है",
        "ta": "சரி",
        "kn": "ಸರಿ",
        "ml": "ശരി",
        "mr": "ठीक आहे",
        "bn": "ঠিক আছে",
        "es": "Está bien",
        "fr": "D'accord",
        "ar": "حسنا",
    },
    "i love you": {
        "te": "నేను నిన్ను ప్రేమిస్తున్నాను",
        "hi": "मैं तुमसे प्यार करता हूँ",
        "ta": "நான் உன்னை நேசிக்கிறேன்",
        "kn": "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ",
        "ml": "ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു",
        "mr": "मी तुझ्यावर प्रेम करतो",
        "bn": "আমি তোমাকে ভালোবাসি",
        "es": "Te quiero",
        "fr": "Je t'aime",
        "ar": "أحبك",
    },
    "call me": {
        "te": "దయచేసి నాకు ఫోన్ చేయండి",
        "hi": "कृपया मुझे कॉल करें",
        "ta": "தயவுசெய்து எனக்கு அழைக்கவும்",
        "kn": "ದಯವಿಟ್ಟು ನನಗೆ ಕರೆ ಮಾಡಿ",
        "ml": "ദയവായി എന്നെ വിളിക്കൂ",
        "mr": "कृपया मला कॉल करा",
        "bn": "দয়া করে আমাকে কল করুন",
        "es": "Llámame por favor",
        "fr": "Appelez-moi s'il vous plaît",
        "ar": "اتصل بي من فضلك",
    },
    "peace": {
        "te": "శాంతి",
        "hi": "शांति",
        "ta": "அமைதி",
        "kn": "ಶಾಂತಿ",
        "ml": "സമാധാനം",
        "mr": "शांतता",
        "bn": "শান্তি",
        "es": "Paz",
        "fr": "Paix",
        "ar": "سلام",
    },
    "please": {
        "te": "దయచేసి",
        "hi": "कृपया",
        "ta": "தயவுசெய்து",
        "kn": "ದಯವಿಟ್ಟು",
        "ml": "ദയവായി",
        "mr": "कृपया",
        "bn": "দয়া করে",
        "es": "Por favor",
        "fr": "S'il vous plaît",
        "ar": "من فضلك",
    },
    "sorry": {
        "te": "క్షమించండి",
        "hi": "माफ़ कीजिए",
        "ta": "மன்னிக்கவும்",
        "kn": "ಕ್ಷಮಿಸಿ",
        "ml": "ക്ഷമിക്കണം",
        "mr": "माफ करा",
        "bn": "দুঃখিত",
        "es": "Lo siento",
        "fr": "Désolé",
        "ar": "آسف",
    },
    "how are you": {
        "te": "మీరు ఎలా ఉన్నారు?",
        "hi": "आप कैसे हैं?",
        "ta": "நீங்கள் எப்படி இருக்கிறீர்கள்?",
        "kn": "ನೀವು ಹೇಗಿದ್ದೀರಿ?",
        "ml": "നിങ്ങൾക്ക് സുഖമാണോ?",
        "mr": "तुम्ही कसे आहात?",
        "bn": "আপনি কেমন আছেন?",
        "es": "¿Cómo estás?",
        "fr": "Comment allez-vous?",
        "ar": "كيف حالك؟",
    },
    "do you need water": {
        "te": "మీకు నీరు కావాలా?",
        "hi": "क्या आपको पानी चाहिए?",
        "ta": "உங்களுக்கு தண்ணீர் வேண்டுமா?",
        "kn": "ನಿಮಗೆ ನೀರು ಬೇಕಾ?",
        "ml": "നിങ്ങൾക്ക് വെള്ളം വേണോ?",
        "mr": "तुम्हाला पाणी हवे आहे का?",
        "bn": "আপনার কি জল দরকার?",
        "es": "¿Necesitas agua?",
        "fr": "Avez-vous besoin d'eau?",
        "ar": "هل تحتاج إلى ماء؟",
    },
    "do you need help": {
        "te": "మీకు సహాయం కావాలా?",
        "hi": "क्या आपको मदद चाहिए?",
        "ta": "உங்களுக்கு உதவி வேண்டுமா?",
        "kn": "ನಿಮಗೆ ಸಹಾಯ ಬೇಕಾ?",
        "ml": "നിങ്ങൾക്ക് സഹായം വേണോ?",
        "mr": "तुम्हाला मदत हवी आहे का?",
        "bn": "আপনার কি সাহায্য দরকার?",
        "es": "¿Necesitas ayuda?",
        "fr": "Avez-vous besoin d'aide?",
        "ar": "هل تحتاج إلى مساعدة؟",
    },
    "wait please": {
        "te": "దయచేసి వేచి ఉండండి",
        "hi": "कृपया प्रतीक्षा करें",
        "ta": "தயவுசெய்து காத்திருக்கவும்",
        "kn": "ದಯವಿಟ್ಟು ಕಾಯಿರಿ",
        "ml": "ദയവായി കാത്തിരിക്കൂ",
        "mr": "कृपया थांबा",
        "bn": "দয়া করে অপেক্ষা করুন",
        "es": "Por favor espera",
        "fr": "Veuillez patienter",
        "ar": "انتظر من فضلك",
    },
}

STOP_WORDS = {
    "is", "am", "are", "was", "were", "the", "a", "an", "to", "of", "for",
    "in", "on", "at", "with", "and", "or", "that", "this", "do", "does",
    "did", "can", "could", "would", "will", "be", "been", "being"
}


def normalize_lang(lang: Optional[str]) -> str:
    if not lang:
        return "en"
    base = lang.split("-")[0].strip().lower()
    return base if base in SUPPORTED_LANGUAGES else "en"


def _call_gemini(prompt: str, api_key: Optional[str] = None) -> Optional[str]:
    key = (api_key or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not key or requests is None:
        return None
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 200},
    }
    try:
        resp = requests.post(url, json=payload, timeout=8)
        if resp.status_code != 200:
            return None
        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            return None
        parts = candidates[0].get("content", {}).get("parts", [])
        if parts and "text" in parts[0]:
            return parts[0]["text"].strip()
    except Exception:
        return None
    return None


def _is_ascii_english(text: str) -> bool:
    return bool(re.fullmatch(r"[a-zA-Z0-9\s.,!?'\"-]+", (text or "").strip()))


def translate_text(
    text: str,
    source_lang: str = "en",
    target_lang: str = "en",
    api_key: Optional[str] = None,
) -> Dict[str, str]:
    clean = (text or "").strip()
    src = normalize_lang(source_lang)
    tgt = normalize_lang(target_lang)

    if src != "en" and _is_ascii_english(clean):
        src = "en"

    if not clean:
        return {"translated": "", "provider": "none", "targetLang": tgt}

    if src == tgt:
        return {"translated": clean, "provider": "identity", "targetLang": tgt}

    lowered = re.sub(r"[.!?,]+$", "", clean.lower()).strip()
    if src == "en" and lowered in OFFLINE_PHRASES and tgt in OFFLINE_PHRASES[lowered]:
        return {
            "translated": OFFLINE_PHRASES[lowered][tgt],
            "provider": "offline-phrasebook",
            "targetLang": tgt,
        }

    tgt_name = SUPPORTED_LANGUAGES[tgt]["name"]
    src_name = SUPPORTED_LANGUAGES[src]["name"]
    gemini_out = _call_gemini(
        f"Translate the following {src_name} message into natural, polite {tgt_name}. "
        f"Return ONLY the translated text without quotes or explanation:\n{clean}",
        api_key=api_key,
    )
    if gemini_out:
        return {"translated": gemini_out, "provider": "gemini", "targetLang": tgt}

    if requests is not None:
        try:
            resp = requests.get(
                "https://api.mymemory.translated.net/get",
                params={"q": clean, "langpair": f"{src}|{tgt}"},
                timeout=6,
            )
            if resp.status_code == 200:
                payload = resp.json()
                translated = payload.get("responseData", {}).get("translatedText", "")
                if translated and "MYMEMORY WARNING" not in translated.upper():
                    return {
                        "translated": translated.strip(),
                        "provider": "mymemory",
                        "targetLang": tgt,
                    }
        except Exception:
            pass

    return {"translated": clean, "provider": "fallback-original", "targetLang": tgt}


def polish_sign_tokens(
    tokens: List[str],
    target_lang: str = "en",
    api_key: Optional[str] = None,
) -> Dict[str, str]:
    cleaned = [t.strip() for t in tokens if t and t.strip()]
    if not cleaned:
        return {"english": "", "translated": "", "provider": "none"}

    raw_phrase = " ".join(cleaned)
    tgt = normalize_lang(target_lang)

    lower_tokens = [t.lower() for t in cleaned]
    if lower_tokens == ["help"]:
        english = "Please help me."
    elif lower_tokens == ["water"]:
        english = "I need water, please."
    elif lower_tokens == ["food"]:
        english = "I need food, please."
    elif lower_tokens == ["doctor"]:
        english = "I need a doctor."
    elif len(lower_tokens) == 1:
        english = cleaned[0].capitalize()
    else:
        english = raw_phrase.capitalize()

    gemini_english = _call_gemini(
        "Convert these sign language words/letters into one short, natural, polite English sentence "
        "(preserve the exact intent, return ONLY the sentence):\n"
        f"{raw_phrase}",
        api_key=api_key,
    )
    provider = "rules"
    if gemini_english:
        english = gemini_english
        provider = "gemini"

    tr = translate_text(english, source_lang="en", target_lang=tgt, api_key=api_key)
    return {
        "english": english,
        "translated": tr["translated"],
        "provider": tr["provider"] if provider == "rules" else "gemini",
    }


def text_to_sign_gloss(text: str) -> List[str]:
    clean = re.sub(r"[^a-zA-Z0-9\s]", " ", (text or "").lower())
    words = [w for w in clean.split() if w]
    gloss: List[str] = []
    i = 0
    while i < len(words):
        w = words[i]
        if w == "thank" and i + 1 < len(words) and words[i + 1] == "you":
            gloss.append("THANK YOU")
            i += 2
            continue
        if w == "call" and i + 1 < len(words) and words[i + 1] == "me":
            gloss.append("CALL ME")
            i += 2
            continue
        if (
            w == "i"
            and i + 2 < len(words)
            and words[i + 1] == "love"
            and words[i + 2] == "you"
        ):
            gloss.append("I LOVE YOU")
            i += 3
            continue

        if w in STOP_WORDS and len(words) > 2:
            i += 1
            continue
        if w in {"i", "me", "my"}:
            gloss.append("ME")
        elif w in {"you", "your"}:
            gloss.append("YOU")
        elif w in {"hi", "hey", "hello", "namaste"}:
            gloss.append("HELLO")
        elif w in {"thanks", "thank"}:
            gloss.append("THANK YOU")
        elif w in {"ok", "okay", "fine"}:
            gloss.append("OKAY")
        else:
            gloss.append(w.upper())
        i += 1
    return gloss

