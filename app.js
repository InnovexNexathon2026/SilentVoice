/**
 * SignBridge AI - Main Application Controller
 * Coordinates Voice -> Text + Sign Avatar and Camera Sign -> Text + Mother-Tongue Voice.
 */
(function () {
    const SETTINGS_KEY = "signbridge_settings_v1";

    const state = {
        settings: loadSettings(),
        micListening: false,
        userStoppedMic: false,
        lastFinalTranscript: "",
        currentGloss: [],
        signTokens: [],
        signHistoryEntries: [],
        lastTranslatedMotherTongue: "",
        dwellLabel: null,
        dwellStart: 0,
        lastConfirmedLabel: null,
        lastConfirmedAt: 0,
    };

    function loadSettings() {
        try {
            const raw = localStorage.getItem(SETTINGS_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return {
                geminiApiKey: parsed.geminiApiKey || "",
                dwellMs: Number(parsed.dwellMs) || 850,
                ttsRate: Number(parsed.ttsRate) || 1.0,
            };
        } catch {
            return { geminiApiKey: "", dwellMs: 850, ttsRate: 1.0 };
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
        } catch {
            // Ignore storage errors
        }
    }

    // DOM References
    const els = {
        aiStatusBadge: document.getElementById("aiStatusBadge"),
        aiStatusText: document.getElementById("aiStatusText"),
        bridgeWorkspace: document.getElementById("bridgeWorkspace"),
        modeBtns: document.querySelectorAll(".mode-btn"),
        contrastToggleBtn: document.getElementById("contrastToggleBtn"),
        dictionaryBtn: document.getElementById("dictionaryBtn"),
        settingsBtn: document.getElementById("settingsBtn"),
        hearingLangSelect: document.getElementById("hearingLangSelect"),
        deafLangSelect: document.getElementById("deafLangSelect"),

        // Voice -> Sign
        micPulse: document.getElementById("micPulse"),
        micStateLabel: document.getElementById("micStateLabel"),
        startSpeechBtn: document.getElementById("startSpeechBtn"),
        stopSpeechBtn: document.getElementById("stopSpeechBtn"),
        recordAudioBtn: document.getElementById("recordAudioBtn"),
        speechFallbackNote: document.getElementById("speechFallbackNote"),
        clearSpeechBtn: document.getElementById("clearSpeechBtn"),
        manualTextForm: document.getElementById("manualTextForm"),
        manualTextInput: document.getElementById("manualTextInput"),
        spokenChips: document.querySelectorAll(".spoken-chip"),
        speechConfidenceNote: document.getElementById("speechConfidenceNote"),
        spokenTranscript: document.getElementById("spokenTranscript"),
        deafTranslatedCaption: document.getElementById("deafTranslatedCaption"),
        avatarCurrentWord: document.getElementById("avatarCurrentWord"),
        avatarMotionHint: document.getElementById("avatarMotionHint"),
        avatarSubBadge: document.getElementById("avatarSubBadge"),
        signAvatarCanvas: document.getElementById("signAvatarCanvas"),
        replaySignBtn: document.getElementById("replaySignBtn"),
        signSpeedSelect: document.getElementById("signSpeedSelect"),
        signGlossChips: document.getElementById("signGlossChips"),

        // Sign -> Voice
        recognitionModeSelect: document.getElementById("recognitionModeSelect"),
        startCameraBtn: document.getElementById("startCameraBtn"),
        stopCameraBtn: document.getElementById("stopCameraBtn"),
        mirrorCamToggle: document.getElementById("mirrorCamToggle"),
        autoSpeakToggle: document.getElementById("autoSpeakToggle"),
        signVideo: document.getElementById("signVideo"),
        signOverlayCanvas: document.getElementById("signOverlayCanvas"),
        cameraPlaceholder: document.getElementById("cameraPlaceholder"),
        detectedSignEmoji: document.getElementById("detectedSignEmoji"),
        detectedSignText: document.getElementById("detectedSignText"),
        detectedConfidence: document.getElementById("detectedConfidence"),
        dwellStatusText: document.getElementById("dwellStatusText"),
        handsCountBadge: document.getElementById("handsCountBadge"),
        dwellProgressBar: document.getElementById("dwellProgressBar"),
        simSignChips: document.querySelectorAll(".sim-sign-chip"),
        addSpaceBtn: document.getElementById("addSpaceBtn"),
        undoSignBtn: document.getElementById("undoSignBtn"),
        clearSignBtn: document.getElementById("clearSignBtn"),
        signSentenceText: document.getElementById("signSentenceText"),
        motherTongueLabel: document.getElementById("motherTongueLabel"),
        translationProviderTag: document.getElementById("translationProviderTag"),
        motherTongueText: document.getElementById("motherTongueText"),
        polishSentenceBtn: document.getElementById("polishSentenceBtn"),
        speakOutputBtn: document.getElementById("speakOutputBtn"),

        // Custom Trainer
        customSignLabelInput: document.getElementById("customSignLabelInput"),
        trainCustomSignBtn: document.getElementById("trainCustomSignBtn"),
        trainerStatus: document.getElementById("trainerStatus"),
        customSignsList: document.getElementById("customSignsList"),

        // Conversation Timeline
        conversationTimeline: document.getElementById("conversationTimeline"),
        exportTranscriptBtn: document.getElementById("exportTranscriptBtn"),
        clearHistoryBtn: document.getElementById("clearHistoryBtn"),

        // Modals & Toasts
        dictionaryModal: document.getElementById("dictionaryModal"),
        dictionaryGrid: document.getElementById("dictionaryGrid"),
        settingsModal: document.getElementById("settingsModal"),
        geminiKeyInput: document.getElementById("geminiKeyInput"),
        dwellTimeSlider: document.getElementById("dwellTimeSlider"),
        dwellTimeValue: document.getElementById("dwellTimeValue"),
        ttsRateSlider: document.getElementById("ttsRateSlider"),
        ttsRateValue: document.getElementById("ttsRateValue"),
        saveSettingsBtn: document.getElementById("saveSettingsBtn"),
        toastContainer: document.getElementById("toastContainer"),
    };

    const Translator = window.SignBridgeTranslator;
    const AvatarMod = window.SignBridgeAvatar;
    const EngineMod = window.SignBridgeEngine;

    function showToast(msg) {
        const div = document.createElement("div");
        div.className = "toast";
        div.textContent = msg;
        els.toastContainer.appendChild(div);
        setTimeout(() => div.remove(), 3400);
    }

    // Initialize Sign Avatar Player
    const avatarPlayer = new AvatarMod.SignAvatarPlayer(els.signAvatarCanvas, {
        onStep(step) {
            els.avatarCurrentWord.textContent = step.label;
            els.avatarMotionHint.textContent = step.hint;
            els.avatarSubBadge.textContent = step.subBadge;
            const chips = els.signGlossChips.querySelectorAll(".gloss-chip");
            chips.forEach((chip, idx) => {
                chip.classList.toggle("active", idx === step.glossIndex);
            });
        },
        onComplete() {
            const chips = els.signGlossChips.querySelectorAll(".gloss-chip");
            chips.forEach((chip) => chip.classList.remove("active"));
        },
    });

    // Initialize Webcam AI Sign Engine
    const signEngine = new EngineMod.SignRecognitionEngine({
        videoEl: els.signVideo,
        canvasEl: els.signOverlayCanvas,
        onHandsCount(count) {
            els.handsCountBadge.textContent = count === 1 ? "1 hand" : `${count} hands`;
        },
        onDetection(det) {
            handleLiveDetection(det);
        },
        onError(err) {
            console.error(err);
        },
    });

    // Backend health check
    Translator.checkBackendHealth().then((info) => {
        if (info.ok) {
            els.aiStatusText.textContent = info.geminiConfigured ? "AI Backend + Gemini" : "AI Backend Online";
        } else {
            els.aiStatusText.textContent = "Browser AI Ready";
        }
    });

    // Layout mode switcher
    els.modeBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            els.modeBtns.forEach((b) => {
                b.classList.remove("active");
                b.setAttribute("aria-selected", "false");
            });
            btn.classList.add("active");
            btn.setAttribute("aria-selected", "true");
            const mode = btn.dataset.mode;
            els.bridgeWorkspace.className = `bridge-grid mode-${mode}`;
        });
    });

    // High Contrast toggle
    els.contrastToggleBtn.addEventListener("click", () => {
        const active = document.body.classList.toggle("high-contrast");
        els.contrastToggleBtn.setAttribute("aria-pressed", String(active));
        showToast(active ? "High-Contrast Accessibility Mode Enabled" : "Standard Theme Restored");
    });

    // Modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.getElementById(btn.dataset.closeModal).classList.add("hidden");
        });
    });

    els.dictionaryBtn.addEventListener("click", () => {
        renderDictionary();
        els.dictionaryModal.classList.remove("hidden");
    });

    els.settingsBtn.addEventListener("click", () => {
        els.geminiKeyInput.value = state.settings.geminiApiKey;
        els.dwellTimeSlider.value = String(state.settings.dwellMs);
        els.dwellTimeValue.textContent = `${state.settings.dwellMs} ms`;
        els.ttsRateSlider.value = String(state.settings.ttsRate);
        els.ttsRateValue.textContent = `${state.settings.ttsRate.toFixed(1)}x`;
        els.settingsModal.classList.remove("hidden");
    });

    els.dwellTimeSlider.addEventListener("input", () => {
        els.dwellTimeValue.textContent = `${els.dwellTimeSlider.value} ms`;
    });

    els.ttsRateSlider.addEventListener("input", () => {
        els.ttsRateValue.textContent = `${Number(els.ttsRateSlider.value).toFixed(1)}x`;
    });

    els.saveSettingsBtn.addEventListener("click", () => {
        state.settings.geminiApiKey = els.geminiKeyInput.value.trim();
        state.settings.dwellMs = Number(els.dwellTimeSlider.value);
        state.settings.ttsRate = Number(els.ttsRateSlider.value);
        saveSettings();
        els.settingsModal.classList.add("hidden");
        showToast("Settings saved");
    });

    function renderDictionary() {
        els.dictionaryGrid.innerHTML = "";
        Object.entries(AvatarMod.WORD_SIGNS).forEach(([word, info]) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "dict-card";
            card.innerHTML = `
                <span class="dict-emoji">${info.emoji}</span>
                <span class="dict-title">${word}</span>
                <span class="dict-desc">${info.hint}</span>
            `;
            card.addEventListener("click", () => {
                els.dictionaryModal.classList.add("hidden");
                renderGlossChips([word]);
                avatarPlayer.playSingleWord(word);
                showToast(`Previewing sign: ${word}`);
            });
            els.dictionaryGrid.appendChild(card);
        });
    }

    // ================================
    // LEFT PANEL: VOICE -> TEXT & SIGN
    // ================================
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;
    let interimFlushTimer = null;
    let lastInterimCommitted = "";

    if (!SpeechRecognition) {
        els.speechConfidenceNote.textContent = "Speech API unavailable in this browser — use AI Voice Record or text";
        els.startSpeechBtn.disabled = true;
        els.recordAudioBtn.classList.remove("hidden");
    } else {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
            state.micListening = true;
            els.micPulse.classList.add("listening");
            els.micStateLabel.textContent = "Listening...";
            els.startSpeechBtn.disabled = true;
            els.stopSpeechBtn.disabled = false;
            els.speechConfidenceNote.textContent = `Mic active (${Translator.getLangMeta(els.hearingLangSelect.value).name}) — speak now`;
        };

        recognition.onaudiostart = () => {
            els.speechConfidenceNote.textContent = "Mic ready — speak normally";
        };

        recognition.onspeechstart = () => {
            els.speechConfidenceNote.textContent = "Voice detected...";
        };

        recognition.onend = () => {
            state.micListening = false;
            els.micPulse.classList.remove("listening");
            els.micStateLabel.textContent = "Mic Idle";
            els.startSpeechBtn.disabled = false;
            els.stopSpeechBtn.disabled = true;
            if (!state.userStoppedMic && recognition) {
                setTimeout(() => {
                    if (state.userStoppedMic || state.micListening) return;
                    try {
                        recognition.lang = els.hearingLangSelect.value;
                        recognition.start();
                    } catch {
                        // Already started or stopped
                    }
                }, 180);
            }
        };

        recognition.onerror = (event) => {
            const fatalErrors = new Set(["not-allowed", "service-not-allowed", "audio-capture", "network"]);
            if (fatalErrors.has(event.error)) {
                state.userStoppedMic = true;
            }
            if (event.error === "not-allowed" || event.error === "service-not-allowed") {
                showToast("Microphone permission denied. Allow mic in Chrome address bar or type below.");
                els.spokenTranscript.textContent = "Microphone blocked. Click the lock/mic icon in Chrome's address bar to allow microphone access, or type your message below.";
            } else if (event.error === "audio-capture") {
                showToast("No microphone detected. Check your mic or type below.");
            } else if (event.error === "network") {
                els.recordAudioBtn.classList.remove("hidden");
                els.speechFallbackNote.classList.remove("hidden");
                showToast("Chrome Speech API network error — see fallback options.");
            } else if (event.error === "no-speech") {
                els.speechConfidenceNote.textContent = "No speech heard yet — keep speaking";
                return;
            }
            els.speechConfidenceNote.textContent = `Mic note: ${event.error}`;
        };

        recognition.onresult = (event) => {
            let interim = "";
            let finalChunk = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const text = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalChunk += text + " ";
                } else {
                    interim += text;
                }
            }

            const cleanInterim = interim.trim();
            const cleanFinal = finalChunk.trim();

            if (cleanFinal) {
                if (interimFlushTimer) {
                    clearTimeout(interimFlushTimer);
                    interimFlushTimer = null;
                }
                if (cleanFinal !== lastInterimCommitted) {
                    handleHearingMessage(cleanFinal, true);
                }
                lastInterimCommitted = "";
                return;
            }

            if (cleanInterim) {
                els.spokenTranscript.textContent = cleanInterim;
                els.speechConfidenceNote.textContent = "Hearing live speech...";
                if (interimFlushTimer) clearTimeout(interimFlushTimer);
                interimFlushTimer = setTimeout(() => {
                    if (cleanInterim && cleanInterim !== lastInterimCommitted) {
                        lastInterimCommitted = cleanInterim;
                        handleHearingMessage(cleanInterim, true);
                    }
                }, 950);
            }
        };
    }

    els.startSpeechBtn.addEventListener("click", () => {
        if (!recognition) {
            showToast("Speech recognition is not supported in this browser. Use Google Chrome or type below.");
            return;
        }
        state.userStoppedMic = false;
        lastInterimCommitted = "";
        recognition.lang = els.hearingLangSelect.value;
        try {
            recognition.start();
        } catch (err) {
            showToast("Could not start microphone: " + (err && err.message ? err.message : "try again"));
        }
    });

    els.stopSpeechBtn.addEventListener("click", () => {
        if (!recognition) return;
        state.userStoppedMic = true;
        if (interimFlushTimer) {
            clearTimeout(interimFlushTimer);
            interimFlushTimer = null;
        }
        recognition.stop();
    });

    // Fallback MediaRecorder -> Gemini Audio Transcription
    let fallbackRecorder = null;
    let fallbackChunks = [];
    let fallbackStream = null;
    let isFallbackRecording = false;

    async function toggleFallbackRecorder() {
        if (isFallbackRecording && fallbackRecorder) {
            fallbackRecorder.stop();
            return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showToast("Microphone recording is unavailable in this browser/context.");
            return;
        }
        try {
            fallbackStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
            fallbackRecorder = new MediaRecorder(fallbackStream, { mimeType });
            fallbackChunks = [];

            fallbackRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) fallbackChunks.push(e.data);
            };

            fallbackRecorder.onstop = async () => {
                isFallbackRecording = false;
                els.recordAudioBtn.textContent = "🔴 Record AI Voice";
                els.micPulse.classList.remove("listening");
                els.micStateLabel.textContent = "Transcribing...";
                if (fallbackStream) {
                    fallbackStream.getTracks().forEach((t) => t.stop());
                    fallbackStream = null;
                }

                const blob = new Blob(fallbackChunks, { type: mimeType });
                const reader = new FileReader();
                reader.onloadend = async () => {
                    const dataUrl = String(reader.result || "");
                    const base64 = dataUrl.split(",")[1] || "";
                    const res = await Translator.transcribeRecordedAudio(
                        base64,
                        mimeType,
                        els.hearingLangSelect.value,
                        state.settings.geminiApiKey
                    );
                    els.micStateLabel.textContent = "Mic Idle";
                    if (res.ok && res.transcript) {
                        els.speechFallbackNote.classList.add("hidden");
                        handleHearingMessage(res.transcript, true);
                    } else {
                        showToast(res.error || "Could not transcribe audio.");
                        els.speechConfidenceNote.textContent = res.error || "Transcription unavailable";
                    }
                };
                reader.readAsDataURL(blob);
            };

            fallbackRecorder.start();
            isFallbackRecording = true;
            els.recordAudioBtn.textContent = "⏹️ Stop & Transcribe";
            els.micPulse.classList.add("listening");
            els.micStateLabel.textContent = "Recording...";
            els.speechConfidenceNote.textContent = "Speak now, then click Stop & Transcribe";
        } catch (err) {
            showToast("Microphone error: " + (err && err.message ? err.message : err));
        }
    }

    els.recordAudioBtn.addEventListener("click", toggleFallbackRecorder);

    els.clearSpeechBtn.addEventListener("click", () => {
        els.spokenTranscript.textContent = "Cleared. Tap \"Start Speaking\" or type below.";
        els.deafTranslatedCaption.classList.add("hidden");
        els.deafTranslatedCaption.textContent = "";
        els.signGlossChips.innerHTML = `<span class="gloss-empty">Speak or select a phrase to see step-by-step signs</span>`;
        els.avatarCurrentWord.textContent = "READY";
        els.avatarMotionHint.textContent = "Waiting for speech or text";
        avatarPlayer.stop();
    });

    els.manualTextForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = els.manualTextInput.value.trim();
        if (!text) return;
        els.manualTextInput.value = "";
        handleHearingMessage(text, true);
    });

    els.spokenChips.forEach((chip) => {
        chip.addEventListener("click", () => {
            handleHearingMessage(chip.dataset.phrase, true);
        });
    });

    els.replaySignBtn.addEventListener("click", () => avatarPlayer.replay());
    els.signSpeedSelect.addEventListener("change", () => {
        avatarPlayer.setSpeed(els.signSpeedSelect.value);
    });

    function renderGlossChips(glossTokens) {
        state.currentGloss = glossTokens;
        if (!glossTokens.length) {
            els.signGlossChips.innerHTML = `<span class="gloss-empty">No signs to play</span>`;
            return;
        }
        els.signGlossChips.innerHTML = "";
        glossTokens.forEach((token, idx) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "gloss-chip";
            btn.textContent = token;
            btn.addEventListener("click", () => avatarPlayer.jumpToGlossIndex(idx));
            els.signGlossChips.appendChild(btn);
        });
    }

    async function handleHearingMessage(rawText, addToHistory = true) {
        const text = (rawText || "").trim();
        if (!text) return;

        els.spokenTranscript.textContent = text;
        els.speechConfidenceNote.textContent = "Converted to captions & sign language";

        const hearingLang = els.hearingLangSelect.value;
        const deafLang = els.deafLangSelect.value;
        const effectiveSourceLang = Translator.isAsciiEnglish(text) ? "en-IN" : hearingLang;

        // Translate caption for deaf reader if reading language differs from spoken text language
        let deafCaption = text;
        if (Translator.getLangMeta(effectiveSourceLang).code !== Translator.getLangMeta(deafLang).code) {
            const tr = await Translator.translateText(text, effectiveSourceLang, deafLang, state.settings.geminiApiKey);
            deafCaption = tr.translated || text;
            els.deafTranslatedCaption.textContent = `Caption (${Translator.getLangMeta(deafLang).name}): ${deafCaption}`;
            els.deafTranslatedCaption.classList.remove("hidden");
        } else {
            els.deafTranslatedCaption.classList.add("hidden");
        }

        // Convert to English for sign gloss mapping only if spoken text is non-English
        let englishForGloss = text;
        if (Translator.getLangMeta(effectiveSourceLang).code !== "en") {
            const enTr = await Translator.translateText(text, effectiveSourceLang, "en-IN", state.settings.geminiApiKey);
            englishForGloss = enTr.translated || text;
        }

        const gloss = Translator.textToSignGloss(englishForGloss);
        renderGlossChips(gloss);
        avatarPlayer.playGloss(gloss);

        if (addToHistory) {
            addConversationEntry({
                sender: "hearing",
                primary: text,
                secondary: deafCaption !== text ? deafCaption : `Signs: ${gloss.join(" · ")}`,
                gloss,
            });
        }
    }

    // =========================================
    // RIGHT PANEL: SIGN -> MOTHER-TONGUE VOICE
    // =========================================
    els.startCameraBtn.addEventListener("click", async () => {
        try {
            els.startCameraBtn.disabled = true;
            els.dwellStatusText.textContent = "Starting AI camera & hand model...";
            await signEngine.startCamera();
            els.cameraPlaceholder.classList.add("hidden");
            els.stopCameraBtn.disabled = false;
            els.dwellStatusText.textContent = "Hold steady to confirm sign";
            showToast("AI Sign Camera started");
        } catch (err) {
            els.startCameraBtn.disabled = false;
            els.dwellStatusText.textContent = "Camera unavailable";
            showToast(err.message || "Could not access camera");
        }
    });

    els.stopCameraBtn.addEventListener("click", () => {
        signEngine.stopCamera();
        els.cameraPlaceholder.classList.remove("hidden");
        els.startCameraBtn.disabled = false;
        els.stopCameraBtn.disabled = true;
        els.detectedSignEmoji.textContent = "👀";
        els.detectedSignText.textContent = "Camera stopped";
        els.detectedConfidence.textContent = "--";
        els.dwellProgressBar.style.width = "0%";
    });

    els.recognitionModeSelect.addEventListener("change", () => {
        signEngine.setMode(els.recognitionModeSelect.value);
        state.dwellLabel = null;
        els.dwellProgressBar.style.width = "0%";
        showToast(`Sign mode: ${els.recognitionModeSelect.selectedOptions[0].textContent}`);
    });

    els.mirrorCamToggle.addEventListener("change", () => {
        signEngine.setMirrored(els.mirrorCamToggle.checked);
    });

    function handleLiveDetection(det) {
        const now = performance.now();
        if (!det) {
            els.detectedSignEmoji.textContent = "👀";
            els.detectedSignText.textContent = "Show hand sign...";
            els.detectedConfidence.textContent = "--";
            els.dwellProgressBar.style.width = "0%";
            state.dwellLabel = null;
            return;
        }

        els.detectedSignEmoji.textContent = det.emoji || "🤟";
        els.detectedSignText.textContent = det.label;
        els.detectedConfidence.textContent = `${Math.round(det.confidence * 100)}%`;

        if (state.dwellLabel !== det.label) {
            state.dwellLabel = det.label;
            state.dwellStart = now;
            els.dwellProgressBar.style.width = "8%";
            return;
        }

        const elapsed = now - state.dwellStart;
        const pct = Math.min(100, Math.round((elapsed / state.settings.dwellMs) * 100));
        els.dwellProgressBar.style.width = `${pct}%`;

        // Prevent rapid duplicate triggers of the exact same sign within 1.3s
        const inCooldown =
            state.lastConfirmedLabel === det.label && now - state.lastConfirmedAt < 1300;

        if (elapsed >= state.settings.dwellMs && !inCooldown) {
            state.lastConfirmedLabel = det.label;
            state.lastConfirmedAt = now;
            state.dwellStart = now;
            els.dwellProgressBar.style.width = "100%";
            confirmSignToken(det.label, els.recognitionModeSelect.value !== "words");
        }
    }

    function confirmSignToken(token, isCharacter = false) {
        if (isCharacter && token.length === 1) {
            if (state.signTokens.length === 0 || state.signTokens[state.signTokens.length - 1] === " ") {
                state.signTokens.push(token);
            } else {
                state.signTokens[state.signTokens.length - 1] += token;
            }
        } else {
            state.signTokens.push(token);
        }
        renderSignSentenceAndTranslate(token);
    }

    function getComposedSignPhrase() {
        return state.signTokens.filter((t) => t !== " ").join(" ").trim();
    }

    async function renderSignSentenceAndTranslate(latestToken = null) {
        const phrase = getComposedSignPhrase();
        if (!phrase) {
            els.signSentenceText.textContent = "Show a hand sign to build your message...";
            els.motherTongueText.textContent = "Translated speech for the hearing listener will appear and play here.";
            state.lastTranslatedMotherTongue = "";
            return;
        }

        els.signSentenceText.textContent = phrase;
        const hearingLang = els.hearingLangSelect.value;
        const langMeta = Translator.getLangMeta(hearingLang);
        els.motherTongueLabel.textContent = `MOTHER-TONGUE VOICE OUTPUT (${langMeta.name})`;

        const tr = await Translator.translateText(
            phrase,
            "en-IN",
            hearingLang,
            state.settings.geminiApiKey
        );
        state.lastTranslatedMotherTongue = tr.translated || phrase;
        els.motherTongueText.textContent = state.lastTranslatedMotherTongue;
        els.translationProviderTag.textContent = tr.provider || "instant";

        if (els.autoSpeakToggle.checked && latestToken) {
            // Speak the latest word sign immediately (or full sentence if single word)
            let textToSpeak = state.lastTranslatedMotherTongue;
            if (state.signTokens.length > 1 && latestToken.length > 1) {
                const wordTr = await Translator.translateText(
                    latestToken,
                    "en-IN",
                    hearingLang,
                    state.settings.geminiApiKey
                );
                textToSpeak = wordTr.translated || latestToken;
            }
            Translator.speakMotherTongue(textToSpeak, hearingLang, state.settings.ttsRate);
        }
    }

    // Virtual Sign Simulator buttons
    els.simSignChips.forEach((chip) => {
        chip.addEventListener("click", () => {
            const sign = chip.dataset.sign;
            els.detectedSignEmoji.textContent = EngineMod.SIGN_EMOJIS[sign] || "🤟";
            els.detectedSignText.textContent = sign;
            els.detectedConfidence.textContent = "100%";
            confirmSignToken(sign, false);
        });
    });

    els.addSpaceBtn.addEventListener("click", () => {
        if (state.signTokens.length && state.signTokens[state.signTokens.length - 1] !== " ") {
            state.signTokens.push(" ");
        }
    });

    els.undoSignBtn.addEventListener("click", () => {
        if (!state.signTokens.length) return;
        const last = state.signTokens[state.signTokens.length - 1];
        if (els.recognitionModeSelect.value !== "words" && last.length > 1 && last !== " ") {
            state.signTokens[state.signTokens.length - 1] = last.slice(0, -1);
        } else {
            state.signTokens.pop();
        }
        renderSignSentenceAndTranslate(null);
    });

    els.clearSignBtn.addEventListener("click", () => {
        state.signTokens = [];
        renderSignSentenceAndTranslate(null);
    });

    els.polishSentenceBtn.addEventListener("click", async () => {
        const tokens = state.signTokens.filter((t) => t !== " ");
        if (!tokens.length) {
            showToast("Sign a few words first to polish into a sentence.");
            return;
        }
        const hearingLang = els.hearingLangSelect.value;
        const res = await Translator.polishSignSentence(tokens, hearingLang, state.settings.geminiApiKey);
        if (res.english) {
            state.signTokens = [res.english];
            els.signSentenceText.textContent = res.english;
            state.lastTranslatedMotherTongue = res.translated || res.english;
            els.motherTongueText.textContent = state.lastTranslatedMotherTongue;
            els.translationProviderTag.textContent = res.provider || "polished";
            Translator.speakMotherTongue(state.lastTranslatedMotherTongue, hearingLang, state.settings.ttsRate);
            addConversationEntry({
                sender: "deaf",
                primary: res.english,
                secondary: state.lastTranslatedMotherTongue,
                lang: hearingLang,
            });
        }
    });

    els.speakOutputBtn.addEventListener("click", () => {
        const phrase = getComposedSignPhrase();
        if (!phrase) {
            showToast("Show a sign or tap a quick sign first.");
            return;
        }
        const hearingLang = els.hearingLangSelect.value;
        const toSpeak = state.lastTranslatedMotherTongue || phrase;
        const res = Translator.speakMotherTongue(toSpeak, hearingLang, state.settings.ttsRate);
        if (!res.spoken) {
            showToast(res.reason || "Voice synthesis unavailable");
        }
        addConversationEntry({
            sender: "deaf",
            primary: phrase,
            secondary: toSpeak,
            lang: hearingLang,
        });
    });

    // Update mother-tongue label, mic language & re-translate when language changes
    els.hearingLangSelect.addEventListener("change", () => {
        const meta = Translator.getLangMeta(els.hearingLangSelect.value);
        els.motherTongueLabel.textContent = `MOTHER-TONGUE VOICE OUTPUT (${meta.name})`;
        if (recognition && state.micListening && !state.userStoppedMic) {
            try {
                recognition.stop();
            } catch {
                // Ignore
            }
        }
        if (getComposedSignPhrase()) {
            renderSignSentenceAndTranslate(null);
        }
    });

    // =========================================
    // CUSTOM SIGN TRAINER (KNN)
    // =========================================
    function renderCustomSignsList() {
        const items = signEngine.getCustomSignLabels();
        els.customSignsList.innerHTML = "";
        if (!items.length) {
            els.trainerStatus.textContent = "No custom signs trained yet.";
            return;
        }
        els.trainerStatus.textContent = `${items.length} custom sign(s) active in browser AI.`;
        items.forEach(({ label, samples }) => {
            const tag = document.createElement("span");
            tag.className = "custom-sign-tag";
            tag.innerHTML = `<span>${label} (${samples})</span>`;
            const del = document.createElement("button");
            del.type = "button";
            del.textContent = "✕";
            del.title = `Delete ${label}`;
            del.addEventListener("click", () => {
                signEngine.deleteCustomSign(label);
                renderCustomSignsList();
            });
            tag.appendChild(del);
            els.customSignsList.appendChild(tag);
        });
    }

    els.trainCustomSignBtn.addEventListener("click", () => {
        const label = els.customSignLabelInput.value.trim();
        if (!label) {
            showToast("Enter a sign meaning first (e.g. Medicine, Bus).");
            return;
        }
        if (!signEngine.running) {
            showToast("Start the Sign Camera first so the AI can capture your hand pose.");
            return;
        }
        els.trainerStatus.textContent = `Hold "${label.toUpperCase()}" steady in front of camera...`;
        signEngine.startTrainingCapture(
            label,
            15,
            (done, total) => {
                els.trainerStatus.textContent = `Capturing "${label.toUpperCase()}": ${done}/${total} frames...`;
            },
            (savedLabel, count) => {
                els.customSignLabelInput.value = "";
                renderCustomSignsList();
                showToast(`AI learned "${savedLabel}" (${count} samples)! Try showing it now.`);
            }
        );
    });

    renderCustomSignsList();

    // =========================================
    // SHARED TWO-WAY CONVERSATION TIMELINE
    // =========================================
    function addConversationEntry({ sender, primary, secondary, gloss = null, lang = "en-IN" }) {
        const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        state.signHistoryEntries.push({ sender, primary, secondary, gloss, lang, time });

        const empty = els.conversationTimeline.querySelector(".timeline-empty");
        if (empty) empty.remove();

        const item = document.createElement("div");
        item.className = `chat-entry from-${sender}`;

        const body = document.createElement("div");
        const meta = document.createElement("div");
        meta.className = "chat-meta";
        meta.textContent =
            sender === "hearing"
                ? `🗣️ Hearing Person · ${time}`
                : `🤟 Deaf / Mute Person · ${time}`;

        const p1 = document.createElement("div");
        p1.className = "chat-primary";
        p1.textContent = primary;

        body.appendChild(meta);
        body.appendChild(p1);

        if (secondary && secondary !== primary) {
            const p2 = document.createElement("div");
            p2.className = "chat-secondary";
            p2.textContent = secondary;
            body.appendChild(p2);
        }

        const replayBtn = document.createElement("button");
        replayBtn.type = "button";
        replayBtn.className = "btn btn-xs btn-secondary";
        replayBtn.textContent = sender === "hearing" ? "▶ Replay Sign" : "🔊 Speak";
        replayBtn.addEventListener("click", () => {
            if (sender === "hearing" && gloss) {
                renderGlossChips(gloss);
                avatarPlayer.playGloss(gloss);
            } else {
                Translator.speakMotherTongue(secondary || primary, lang, state.settings.ttsRate);
            }
        });

        item.appendChild(body);
        item.appendChild(replayBtn);
        els.conversationTimeline.prepend(item);
    }

    els.clearHistoryBtn.addEventListener("click", () => {
        state.signHistoryEntries = [];
        els.conversationTimeline.innerHTML = `
            <div class="timeline-empty">
                Messages exchanged between the Hearing Person and Deaf/Mute Person will appear here with instant replay.
            </div>
        `;
    });

    els.exportTranscriptBtn.addEventListener("click", () => {
        if (!state.signHistoryEntries.length) {
            showToast("No conversation entries to export yet.");
            return;
        }
        const lines = state.signHistoryEntries.map((e) => {
            const who = e.sender === "hearing" ? "Hearing Person" : "Deaf/Mute Person";
            return `[${e.time}] ${who}: ${e.primary}${e.secondary ? " | " + e.secondary : ""}`;
        });
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "signbridge-conversation.txt";
        a.click();
        URL.revokeObjectURL(url);
    });
})();
