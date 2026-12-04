/**
 * SignBridge AI - Multi-Language Translator & Mother-Tongue Voice Engine
 * Connects to Python backend (/api/translate, /api/polish-sign) when available,
 * and falls back cleanly to built-in phrasebook + MyMemory API + Web Speech Synthesis.
 */
(function (global) {
    const LANGUAGE_META = {
        "en-IN": { code: "en", name: "English", bcp47: "en-IN" },
        "te-IN": { code: "te", name: "Telugu", bcp47: "te-IN" },
        "hi-IN": { code: "hi", name: "Hindi", bcp47: "hi-IN" },
        "ta-IN": { code: "ta", name: "Tamil", bcp47: "ta-IN" },
        "kn-IN": { code: "kn", name: "Kannada", bcp47: "kn-IN" },
        "ml-IN": { code: "ml", name: "Malayalam", bcp47: "ml-IN" },
        "mr-IN": { code: "mr", name: "Marathi", bcp47: "mr-IN" },
        "bn-IN": { code: "bn", name: "Bengali", bcp47: "bn-IN" },
        "es-ES": { code: "es", name: "Spanish", bcp47: "es-ES" },
        "fr-FR": { code: "fr", name: "French", bcp47: "fr-FR" },
        "ar-SA": { code: "ar", name: "Arabic", bcp47: "ar-SA" },
    };

    const OFFLINE_PHRASEBOOK = {
        "hello": {
            te: "నమస్కారం",
            hi: "नमस्ते",
            ta: "வணக்கம்",
            kn: "ನಮಸ್ಕಾರ",
            ml: "നമസ്കാരം",
            mr: "नमस्कार",
            bn: "নমস্কার",
            es: "Hola",
            fr: "Bonjour",
            ar: "مرحبا",
        },
        "thank you": {
            te: "ధన్యవాదాలు",
            hi: "धन्यवाद",
            ta: "நன்றி",
            kn: "ಧನ್ಯವಾದಗಳು",
            ml: "നന്ദി",
            mr: "धन्यवाद",
            bn: "ধন্যবাদ",
            es: "Gracias",
            fr: "Merci",
            ar: "شكرا لك",
        },
        "yes": {
            te: "అవును",
            hi: "हाँ",
            ta: "ஆம்",
            kn: "ಹೌದು",
            ml: "അതെ",
            mr: "हो",
            bn: "হ্যাঁ",
            es: "Sí",
            fr: "Oui",
            ar: "نعم",
        },
        "no": {
            te: "కాదు",
            hi: "नहीं",
            ta: "இல்லை",
            kn: "ಇಲ್ಲ",
            ml: "ഇല്ല",
            mr: "नाही",
            bn: "না",
            es: "No",
            fr: "Non",
            ar: "لا",
        },
        "help": {
            te: "దయచేసి సహాయం చేయండి",
            hi: "कृपया मदद करें",
            ta: "தயவுசெய்து உதவுங்கள்",
            kn: "ದಯವಿಟ್ಟು ಸಹಾಯ ಮಾಡಿ",
            ml: "ദയവായി സഹായിക്കൂ",
            mr: "कृपया मदत करा",
            bn: "দয়া করে সাহায্য করুন",
            es: "Por favor, ayuda",
            fr: "Aidez-moi s'il vous plaît",
            ar: "الرجاء المساعدة",
        },
        "please help me": {
            te: "దయచేసి నాకు సహాయం చేయండి",
            hi: "कृपया मेरी मदद करें",
            ta: "தயவுசெய்து எனக்கு உதவுங்கள்",
            kn: "ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ",
            ml: "ദയവായി എന്നെ സഹായിക്കൂ",
            mr: "कृपया मला मदत करा",
            bn: "দয়া করে আমাকে সাহায্য করুন",
            es: "Por favor ayúdame",
            fr: "Aidez-moi s'il vous plaît",
            ar: "من فضلك ساعدني",
        },
        "water": {
            te: "నాకు నీరు కావాలి",
            hi: "मुझे पानी चाहिए",
            ta: "எனக்கு தண்ணீர் வேண்டும்",
            kn: "ನನಗೆ ನೀರು ಬೇಕು",
            ml: "എനിക്ക് വെള്ളം വേണം",
            mr: "मला पाणी हवे आहे",
            bn: "আমার জল দরকার",
            es: "Necesito agua",
            fr: "J'ai besoin d'eau",
            ar: "أحتاج إلى ماء",
        },
        "i need water please": {
            te: "దయచేసి నాకు నీరు కావాలి",
            hi: "कृपया मुझे पानी चाहिए",
            ta: "தயவுசெய்து எனக்கு தண்ணீர் வேண்டும்",
            kn: "ದಯವಿಟ್ಟು ನನಗೆ ನೀರು ಬೇಕು",
            ml: "ദയവായി എനിക്ക് വെള്ളം തരൂ",
            mr: "कृपया मला पाणी द्या",
            bn: "দয়া করে আমাকে জল দিন",
            es: "Necesito agua por favor",
            fr: "J'ai besoin d'eau s'il vous plaît",
            ar: "أحتاج إلى الماء من فضلك",
        },
        "food": {
            te: "నాకు ఆహారం కావాలి",
            hi: "मुझे खाना चाहिए",
            ta: "எனக்கு உணவு வேண்டும்",
            kn: "ನನಗೆ ಆಹಾರ ಬೇಕು",
            ml: "എനിക്ക് ഭക്ഷണം വേണം",
            mr: "मला जेवण हवे आहे",
            bn: "আমার খাবার দরকার",
            es: "Necesito comida",
            fr: "J'ai besoin de nourriture",
            ar: "أحتاج إلى طعام",
        },
        "doctor": {
            te: "నాకు డాక్టర్ సహాయం కావాలి",
            hi: "मुझे डॉक्टर की मदद चाहिए",
            ta: "எனக்கு மருத்துவர் உதவி வேண்டும்",
            kn: "ನನಗೆ ವೈದ್ಯರ ಸಹಾಯ ಬೇಕು",
            ml: "എനിക്ക് ഡോക്ടറുടെ സഹായം വേണം",
            mr: "मला डॉक्टरांची मदत हवी आहे",
            bn: "আমার ডাক্তারের সাহায্য দরকার",
            es: "Necesito un médico",
            fr: "J'ai besoin d'un médecin",
            ar: "أحتاج إلى طبيب",
        },
        "stop": {
            te: "దయచేసి ఆగండి",
            hi: "कृपया रुकें",
            ta: "தயவுசெய்து நிறுத்துங்கள்",
            kn: "ದಯವಿಟ್ಟು ನಿಲ್ಲಿ",
            ml: "ദയവായി നിർത്തുക",
            mr: "कृपया थांबा",
            bn: "দয়া করে থামুন",
            es: "Por favor detente",
            fr: "Arrêtez s'il vous plaît",
            ar: "توقف من فضلك",
        },
        "okay": {
            te: "సరే, బాగుంది",
            hi: "ठीक है",
            ta: "சரி",
            kn: "ಸರಿ",
            ml: "ശരി",
            mr: "ठीक आहे",
            bn: "ঠিক আছে",
            es: "Está bien",
            fr: "D'accord",
            ar: "حسنا",
        },
        "i love you": {
            te: "నేను నిన్ను ప్రేమిస్తున్నాను",
            hi: "मैं तुमसे प्यार करता हूँ",
            ta: "நான் உன்னை நேசிக்கிறேன்",
            kn: "ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ",
            ml: "ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു",
            mr: "मी तुझ्यावर प्रेम करतो",
            bn: "আমি তোমাকে ভালোবাসি",
            es: "Te quiero",
            fr: "Je t'aime",
            ar: "أحبك",
        },
        "call me": {
            te: "దయచేసి నాకు ఫోన్ చేయండి",
            hi: "कृपया मुझे कॉल करें",
            ta: "தயவுசெய்து எனக்கு அழைக்கவும்",
            kn: "ದಯವಿಟ್ಟು ನನಗೆ ಕರೆ ಮಾಡಿ",
            ml: "ദയവായി എന്നെ വിളിക്കൂ",
            mr: "कृपया मला कॉल करा",
            bn: "দয়া করে আমাকে কল করুন",
            es: "Llámame por favor",
            fr: "Appelez-moi s'il vous plaît",
            ar: "اتصل بي من فضلك",
        },
        "peace": {
            te: "శాంతి",
            hi: "शांति",
            ta: "அமைதி",
            kn: "ಶಾಂತಿ",
            ml: "സമാധാനം",
            mr: "शांतता",
            bn: "শান্তি",
            es: "Paz",
            fr: "Paix",
            ar: "سلام",
        },
        "how are you": {
            te: "మీరు ఎలా ఉన్నారు?",
            hi: "आप कैसे हैं?",
            ta: "நீங்கள் எப்படி இருக்கிறீர்கள்?",
            kn: "ನೀವು ಹೇಗಿದ್ದೀರಿ?",
            ml: "നിങ്ങൾക്ക് സുഖമാണോ?",
            mr: "तुम्ही कसे आहात?",
            bn: "আপনি কেমন আছেন?",
            es: "¿Cómo estás?",
            fr: "Comment allez-vous?",
            ar: "كيف حالك؟",
        },
        "do you need water": {
            te: "మీకు నీరు కావాలా?",
            hi: "क्या आपको पानी चाहिए?",
            ta: "உங்களுக்கு தண்ணீர் வேண்டுமா?",
            kn: "ನಿಮಗೆ ನೀರು ಬೇಕಾ?",
            ml: "നിങ്ങൾക്ക് വെള്ളം വേണോ?",
            mr: "तुम्हाला पाणी हवे आहे का?",
            bn: "আপনার কি জল দরকার?",
            es: "¿Necesitas agua?",
            fr: "Avez-vous besoin d'eau?",
            ar: "هل تحتاج إلى ماء؟",
        },
        "do you need help": {
            te: "మీకు సహాయం కావాలా?",
            hi: "क्या आपको मदद चाहिए?",
            ta: "உங்களுக்கு உதவி வேண்டுமா?",
            kn: "ನಿಮಗೆ ಸಹಾಯ ಬೇಕಾ?",
            ml: "നിങ്ങൾക്ക് സഹായം വേണോ?",
            mr: "तुम्हाला मदत हवी आहे का?",
            bn: "আপনার কি সাহায্য দরকার?",
            es: "¿Necesitas ayuda?",
            fr: "Avez-vous besoin d'aide?",
            ar: "هل تحتاج إلى مساعدة؟",
        },
        "wait please": {
            te: "దయచేసి వేచి ఉండండి",
            hi: "कृपया प्रतीक्षा करें",
            ta: "தயவுசெய்து காத்திருக்கவும்",
            kn: "ದಯವಿಟ್ಟು ಕಾಯಿರಿ",
            ml: "ദയവായി കാത്തിരിക്കൂ",
            mr: "कृपया थांबा",
            bn: "দয়া করে অপেক্ষা করুন",
            es: "Por favor espera",
            fr: "Veuillez patienter",
            ar: "انتظر من فضلك",
        },
    };

    const STOP_WORDS = new Set([
        "is", "am", "are", "was", "were", "the", "a", "an", "to", "of",
        "for", "in", "on", "at", "with", "and", "or", "that", "this",
        "do", "does", "did", "can", "could", "would", "will", "be"
    ]);

    let backendAvailable = false;
    let cachedVoices = [];

    if ("speechSynthesis" in global) {
        const refreshVoices = () => {
            try {
                cachedVoices = global.speechSynthesis.getVoices() || [];
            } catch {
                cachedVoices = [];
            }
        };
        refreshVoices();
        if (typeof global.speechSynthesis.addEventListener === "function") {
            global.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
        } else {
            global.speechSynthesis.onvoiceschanged = refreshVoices;
        }
    }

    function getLangMeta(bcp47) {
        return LANGUAGE_META[bcp47] || LANGUAGE_META["en-IN"];
    }

    function isHttpServed() {
        return global.location && global.location.protocol.startsWith("http");
    }

    function isLikelyStaticDevServer() {
        if (!global.location) return false;
        // VS Code Live Server ("Go Live") typically uses 5500-5505
        const port = String(global.location.port || "");
        return ["5500", "5501", "5502", "5503", "5504", "5505"].includes(port);
    }

    async function checkBackendHealth() {
        if (!isHttpServed() || isLikelyStaticDevServer()) {
            backendAvailable = false;
            return { ok: false };
        }
        try {
            const res = await fetch("/api/health", { method: "GET" });
            const ct = res.headers.get("content-type") || "";
            if (!res.ok || !ct.includes("application/json")) {
                backendAvailable = false;
                return { ok: false };
            }
            const data = await res.json();
            backendAvailable = Boolean(data && data.ok);
            return data;
        } catch {
            backendAvailable = false;
            return { ok: false };
        }
    }

    function isAsciiEnglish(text) {
        return /^[a-zA-Z0-9\s.,!?'"-]+$/.test((text || "").trim());
    }

    function lookupOfflinePhrase(text, targetCode) {
        const normalized = text
            .toLowerCase()
            .replace(/[.!?,]+/g, "")
            .replace(/\s+/g, " ")
            .trim();
        if (OFFLINE_PHRASEBOOK[normalized] && OFFLINE_PHRASEBOOK[normalized][targetCode]) {
            return OFFLINE_PHRASEBOOK[normalized][targetCode];
        }
        return null;
    }

    function findEnglishKeyFromNative(text) {
        const clean = (text || "").replace(/[.!?,।]+/g, "").trim();
        if (!clean) return null;
        for (const [enKey, map] of Object.entries(OFFLINE_PHRASEBOOK)) {
            for (const val of Object.values(map)) {
                if (val.replace(/[.!?,।]+/g, "").trim() === clean) {
                    return enKey;
                }
            }
        }
        return null;
    }

    async function translateText(text, sourceBcp47, targetBcp47, apiKey = "") {
        const clean = (text || "").trim();
        if (!clean) return { translated: "", provider: "none" };

        let src = getLangMeta(sourceBcp47).code;
        const tgt = getLangMeta(targetBcp47).code;

        // If the text is clearly ASCII English (e.g. quick phrase or typed English),
        // treat source as English so phrasebook & online translation don't misread hi->en.
        if (src !== "en" && isAsciiEnglish(clean)) {
            src = "en";
        }

        if (src === tgt) {
            return { translated: clean, provider: "identity" };
        }

        if (src === "en") {
            const offline = lookupOfflinePhrase(clean, tgt);
            if (offline) {
                return { translated: offline, provider: "offline-phrasebook" };
            }
        } else {
            const matchedEn = findEnglishKeyFromNative(clean);
            if (matchedEn) {
                if (tgt === "en") {
                    return {
                        translated: matchedEn.charAt(0).toUpperCase() + matchedEn.slice(1),
                        provider: "offline-phrasebook",
                    };
                }
                const offline = lookupOfflinePhrase(matchedEn, tgt);
                if (offline) {
                    return { translated: offline, provider: "offline-phrasebook" };
                }
            }
        }

        if (backendAvailable) {
            try {
                const res = await fetch("/api/translate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        text: clean,
                        sourceLang: src,
                        targetLang: tgt,
                        apiKey: apiKey || undefined,
                    }),
                });
                const ct = res.headers.get("content-type") || "";
                if (res.ok && ct.includes("application/json")) {
                    const data = await res.json();
                    if (data.translated) return data;
                }
            } catch {
                // Fall back to direct browser translation
            }
        }

        try {
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(src + "|" + tgt)}`;
            const res = await fetch(url);
            if (res.ok) {
                const data = await res.json();
                const translated = data?.responseData?.translatedText;
                if (translated && !translated.toUpperCase().includes("MYMEMORY WARNING")) {
                    return { translated: translated.trim(), provider: "mymemory" };
                }
            }
        } catch {
            // Offline fallback
        }

        return { translated: clean, provider: "original" };
    }

    function polishTokensLocally(tokens) {
        const clean = tokens.map((t) => t.trim()).filter(Boolean);
        if (!clean.length) return "";
        if (clean.length === 1) {
            const single = clean[0].toLowerCase();
            if (single === "help") return "Please help me.";
            if (single === "water") return "I need water, please.";
            if (single === "food") return "I need food, please.";
            if (single === "doctor") return "I need a doctor.";
            if (single === "stop") return "Please stop.";
            if (single === "hello") return "Hello!";
            if (single === "thank you") return "Thank you!";
        }
        const joined = clean.join(" ");
        return joined.charAt(0).toUpperCase() + joined.slice(1).toLowerCase();
    }

    async function polishSignSentence(tokens, targetBcp47, apiKey = "") {
        const clean = tokens.map((t) => t.trim()).filter(Boolean);
        if (!clean.length) return { english: "", translated: "", provider: "none" };

        if (backendAvailable) {
            try {
                const res = await fetch("/api/polish-sign", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        tokens: clean,
                        targetLang: getLangMeta(targetBcp47).code,
                        apiKey: apiKey || undefined,
                    }),
                });
                const ct = res.headers.get("content-type") || "";
                if (res.ok && ct.includes("application/json")) {
                    const data = await res.json();
                    if (data.english) return data;
                }
            } catch {
                // Fall back to client logic
            }
        }

        const english = polishTokensLocally(clean);
        const tr = await translateText(english, "en-IN", targetBcp47, apiKey);
        return {
            english,
            translated: tr.translated,
            provider: tr.provider,
        };
    }

    function textToSignGloss(englishText) {
        const words = (englishText || "")
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(Boolean);

        const gloss = [];
        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            if (w === "thank" && words[i + 1] === "you") {
                gloss.push("THANK YOU");
                i++;
                continue;
            }
            if (w === "call" && words[i + 1] === "me") {
                gloss.push("CALL ME");
                i++;
                continue;
            }
            if (w === "i" && words[i + 1] === "love" && words[i + 2] === "you") {
                gloss.push("I LOVE YOU");
                i += 2;
                continue;
            }
            if (STOP_WORDS.has(w) && words.length > 2) {
                continue;
            }
            if (w === "i" || w === "me" || w === "my") {
                gloss.push("ME");
            } else if (w === "you" || w === "your") {
                gloss.push("YOU");
            } else if (w === "hi" || w === "hey" || w === "hello" || w === "namaste") {
                gloss.push("HELLO");
            } else if (w === "thanks" || w === "thank") {
                gloss.push("THANK YOU");
            } else if (w === "ok" || w === "okay" || w === "fine") {
                gloss.push("OKAY");
            } else {
                gloss.push(w.toUpperCase());
            }
        }
        return gloss;
    }

    function speakMotherTongue(text, bcp47, rate = 1.0) {
        if (!("speechSynthesis" in global) || !text) {
            return { spoken: false, reason: "Speech synthesis not supported" };
        }
        try {
            global.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            const meta = getLangMeta(bcp47);
            utterance.lang = meta.bcp47;
            utterance.rate = rate;

            const voices = cachedVoices.length
                ? cachedVoices
                : global.speechSynthesis.getVoices();
            if (voices && voices.length > 0) {
                const exact = voices.find((v) => v.lang.toLowerCase() === meta.bcp47.toLowerCase());
                const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(meta.code));
                if (exact) utterance.voice = exact;
                else if (prefix) utterance.voice = prefix;
            }

            global.speechSynthesis.speak(utterance);
            return { spoken: true, lang: meta.bcp47 };
        } catch (err) {
            return { spoken: false, reason: err.message };
        }
    }

    async function transcribeRecordedAudio(audioBase64, mimeType, languageBcp47, apiKey = "") {
        if (backendAvailable) {
            try {
                const res = await fetch("/api/speech-to-text", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        audioBase64,
                        mimeType,
                        language: languageBcp47,
                        apiKey: apiKey || undefined,
                    }),
                });
                const ct = res.headers.get("content-type") || "";
                if (res.ok && ct.includes("application/json")) {
                    return await res.json();
                }
            } catch {
                // Fall back to direct Gemini call below
            }
        }

        const key = (apiKey || "").trim();
        if (!key) {
            return {
                ok: false,
                transcript: "",
                error: "Add a Gemini API key in ⚙️ Settings to transcribe recorded voice.",
            };
        }

        const langName = getLangMeta(languageBcp47).name;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`;
        try {
            const res = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                {
                                    text: `Transcribe the exact speech in this audio (expected language: ${langName}). Return ONLY the spoken words.`,
                                },
                                { inlineData: { mimeType, data: audioBase64 } },
                            ],
                        },
                    ],
                    generationConfig: { temperature: 0.1, maxOutputTokens: 200 },
                }),
            });
            if (!res.ok) {
                return { ok: false, transcript: "", error: `Gemini API error (${res.status})` };
            }
            const data = await res.json();
            const transcript = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
            return { ok: true, transcript, provider: "gemini-audio" };
        } catch (err) {
            return { ok: false, transcript: "", error: err.message };
        }
    }

    global.SignBridgeTranslator = {
        LANGUAGE_META,
        getLangMeta,
        isAsciiEnglish,
        checkBackendHealth,
        translateText,
        polishSignSentence,
        textToSignGloss,
        speakMotherTongue,
        transcribeRecordedAudio,
    };
})(window);
