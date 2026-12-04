/**
 * SignBridge AI - Real-Time Webcam Hand Sign Recognition Engine
 * Uses MediaPipe Hands (21 3D landmarks) + Geometric Sign Classifier +
 * In-Browser KNN Custom Sign Trainer (persisted in localStorage).
 */
(function (global) {
    const STORAGE_KEY_CUSTOM_SIGNS = "signbridge_custom_signs_v1";

    const SIGN_EMOJIS = {
        "HELLO": "👋",
        "STOP": "✋",
        "YES": "👍",
        "NO": "👎",
        "HELP": "✊",
        "OKAY": "👌",
        "I LOVE YOU": "🤟",
        "CALL ME": "🤙",
        "WATER": "💧",
        "PEACE": "✌️",
        "WAIT": "⏳",
        "THANK YOU": "🙏",
        "YOU": "👉",
        "ME": "☝️",
        "DOCTOR": "🏥",
        "FOOD": "🍽️",
    };

    function dist2D(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return Math.hypot(dx, dy);
    }

    function dist3D(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = (a.z || 0) - (b.z || 0);
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    function extractFeatureVector(landmarks) {
        const wrist = landmarks[0];
        const palmScale = Math.max(0.02, dist3D(wrist, landmarks[9]));
        const vec = [];
        for (let i = 0; i < landmarks.length; i++) {
            vec.push((landmarks[i].x - wrist.x) / palmScale);
            vec.push((landmarks[i].y - wrist.y) / palmScale);
            vec.push(((landmarks[i].z || 0) - (wrist.z || 0)) / palmScale);
        }
        return vec;
    }

    function vectorDistance(a, b) {
        let sum = 0;
        for (let i = 0; i < a.length; i++) {
            const d = a[i] - b[i];
            sum += d * d;
        }
        return Math.sqrt(sum / a.length);
    }

    function analyzeHandGeometry(lm) {
        const wrist = lm[0];
        const palmSize = Math.max(0.02, dist2D(wrist, lm[9]));

        const fingerExtended = (mcpIdx, pipIdx, tipIdx) => {
            const dWristTip = dist2D(wrist, lm[tipIdx]);
            const dWristPip = dist2D(wrist, lm[pipIdx]);
            const dMcpTip = dist2D(lm[mcpIdx], lm[tipIdx]);
            const dMcpPip = dist2D(lm[mcpIdx], lm[pipIdx]);
            return dWristTip > dWristPip * 1.1 && dMcpTip > dMcpPip * 1.12;
        };

        const index = fingerExtended(5, 6, 8);
        const middle = fingerExtended(9, 10, 12);
        const ring = fingerExtended(13, 14, 16);
        const pinky = fingerExtended(17, 18, 20);

        // Thumb check using distance from pinky MCP (17) and index MCP (5)
        const thumbToPinkyMcp = dist2D(lm[4], lm[17]);
        const thumbIpToPinkyMcp = dist2D(lm[3], lm[17]);
        const thumbToIndexMcp = dist2D(lm[4], lm[5]);
        const thumb = thumbToPinkyMcp > thumbIpToPinkyMcp * 1.08 && thumbToIndexMcp > palmSize * 0.44;

        const thumbUp = thumb && lm[4].y < lm[3].y && lm[3].y < lm[2].y && lm[4].y < lm[5].y;
        const thumbDown = thumb && lm[4].y > lm[3].y && lm[3].y > lm[2].y && lm[4].y > lm[17].y;

        const pinchThumbIndex = dist2D(lm[4], lm[8]) / palmSize;
        const pinchThumbMiddle = dist2D(lm[4], lm[12]) / palmSize;
        const pinchThumbRing = dist2D(lm[4], lm[16]) / palmSize;
        const pinchThumbPinky = dist2D(lm[4], lm[20]) / palmSize;

        const indexMiddleGap = dist2D(lm[8], lm[12]) / palmSize;
        const indexRingGap = dist2D(lm[8], lm[16]) / palmSize;
        const indexHorizontal = Math.abs(lm[8].x - lm[5].x) > Math.abs(lm[8].y - lm[5].y) * 1.25;

        return {
            palmSize,
            fingers: { thumb, index, middle, ring, pinky },
            thumbUp,
            thumbDown,
            pinchThumbIndex,
            pinchThumbMiddle,
            pinchThumbRing,
            pinchThumbPinky,
            indexMiddleGap,
            indexRingGap,
            indexHorizontal,
        };
    }

    function classifyWords(multiHandLandmarks) {
        if (!multiHandLandmarks || !multiHandLandmarks.length) return null;

        // Two-hand Namaste / Thank You check
        if (multiHandLandmarks.length >= 2) {
            const h1 = multiHandLandmarks[0];
            const h2 = multiHandLandmarks[1];
            const palmScale = Math.max(0.03, dist2D(h1[0], h1[9]));
            const centerDist = dist2D(h1[9], h2[9]) / palmScale;
            const g1 = analyzeHandGeometry(h1).fingers;
            const g2 = analyzeHandGeometry(h2).fingers;
            if (centerDist < 1.35 && g1.index && g1.middle && g2.index && g2.middle) {
                return { label: "THANK YOU", confidence: 0.94, emoji: "🙏" };
            }
        }

        const g = analyzeHandGeometry(multiHandLandmarks[0]);
        const { thumb, index, middle, ring, pinky } = g.fingers;

        if (g.pinchThumbIndex < 0.36 && middle && ring && pinky) {
            return { label: "OKAY", confidence: 0.93, emoji: "👌" };
        }
        if (thumb && index && !middle && !ring && pinky) {
            return { label: "I LOVE YOU", confidence: 0.95, emoji: "🤟" };
        }
        if (thumb && !index && !middle && !ring && pinky) {
            return { label: "CALL ME", confidence: 0.92, emoji: "🤙" };
        }
        if (g.thumbUp && !index && !middle && !ring && !pinky) {
            return { label: "YES", confidence: 0.93, emoji: "👍" };
        }
        if (g.thumbDown && !index && !middle && !ring && !pinky) {
            return { label: "NO", confidence: 0.91, emoji: "👎" };
        }
        if (thumb && index && middle && ring && pinky) {
            if (g.indexMiddleGap < 0.25 && g.indexRingGap < 0.45) {
                return { label: "STOP", confidence: 0.89, emoji: "✋" };
            }
            return { label: "HELLO", confidence: 0.93, emoji: "👋" };
        }
        if (!thumb && index && middle && ring && pinky) {
            return { label: "WAIT", confidence: 0.88, emoji: "⏳" };
        }
        if (!thumb && index && middle && ring && !pinky) {
            return { label: "WATER", confidence: 0.9, emoji: "💧" };
        }
        if (!thumb && index && middle && !ring && !pinky) {
            return { label: "PEACE", confidence: 0.91, emoji: "✌️" };
        }
        if (!thumb && index && !middle && !ring && !pinky) {
            return g.indexHorizontal
                ? { label: "YOU", confidence: 0.87, emoji: "👉" }
                : { label: "ME", confidence: 0.87, emoji: "☝️" };
        }
        if (!thumb && !index && !middle && !ring && !pinky) {
            return { label: "HELP", confidence: 0.88, emoji: "✊" };
        }

        return null;
    }

    function classifyAlphabet(multiHandLandmarks) {
        if (!multiHandLandmarks || !multiHandLandmarks.length) return null;
        const lm = multiHandLandmarks[0];
        const g = analyzeHandGeometry(lm);
        const { thumb, index, middle, ring, pinky } = g.fingers;

        if (g.pinchThumbIndex < 0.35 && middle && ring && pinky) {
            return { label: "F", confidence: 0.91, emoji: "🔤" };
        }
        if (g.pinchThumbIndex < 0.36 && !middle && !ring && !pinky && dist2D(lm[8], lm[12]) / g.palmSize < 0.45) {
            return { label: "O", confidence: 0.86, emoji: "🔤" };
        }
        if (thumb && index && !middle && !ring && !pinky) {
            return g.indexHorizontal
                ? { label: "G", confidence: 0.85, emoji: "🔤" }
                : { label: "L", confidence: 0.92, emoji: "🔤" };
        }
        if (thumb && !index && !middle && !ring && pinky) {
            return { label: "Y", confidence: 0.92, emoji: "🔤" };
        }
        if (!thumb && !index && !middle && !ring && pinky) {
            return { label: "I", confidence: 0.91, emoji: "🔤" };
        }
        if (!thumb && index && middle && ring && pinky) {
            return { label: "B", confidence: 0.9, emoji: "🔤" };
        }
        if (!thumb && index && middle && ring && !pinky) {
            return { label: "W", confidence: 0.91, emoji: "🔤" };
        }
        if (!thumb && index && middle && !ring && !pinky) {
            if (g.indexHorizontal) return { label: "H", confidence: 0.86, emoji: "🔤" };
            if (g.indexMiddleGap < 0.24) return { label: "U", confidence: 0.88, emoji: "🔤" };
            return { label: "V", confidence: 0.91, emoji: "🔤" };
        }
        if (thumb && index && middle && !ring && !pinky) {
            return { label: "K", confidence: 0.87, emoji: "🔤" };
        }
        if (!thumb && index && !middle && !ring && !pinky) {
            return { label: "D", confidence: 0.88, emoji: "🔤" };
        }
        if (thumb && !index && !middle && !ring && !pinky) {
            return { label: "A", confidence: 0.89, emoji: "🔤" };
        }
        if (!thumb && !index && !middle && !ring && !pinky) {
            return { label: "S", confidence: 0.86, emoji: "🔤" };
        }
        return null;
    }

    function classifyNumbers(multiHandLandmarks) {
        if (!multiHandLandmarks || !multiHandLandmarks.length) return null;
        const g = analyzeHandGeometry(multiHandLandmarks[0]);
        const { thumb, index, middle, ring, pinky } = g.fingers;

        if (g.pinchThumbIndex < 0.34 && middle && ring && pinky) {
            return { label: "9", confidence: 0.9, emoji: "🔢" };
        }
        if (g.pinchThumbMiddle < 0.34 && index && ring && pinky) {
            return { label: "8", confidence: 0.88, emoji: "🔢" };
        }
        if (g.pinchThumbRing < 0.34 && index && middle && pinky) {
            return { label: "7", confidence: 0.88, emoji: "🔢" };
        }
        if (g.pinchThumbPinky < 0.34 && index && middle && ring) {
            return { label: "6", confidence: 0.89, emoji: "🔢" };
        }
        if (thumb && index && middle && ring && pinky) {
            return { label: "5", confidence: 0.93, emoji: "🔢" };
        }
        if (!thumb && index && middle && ring && pinky) {
            return { label: "4", confidence: 0.92, emoji: "🔢" };
        }
        if (thumb && index && middle && !ring && !pinky) {
            return { label: "3", confidence: 0.91, emoji: "🔢" };
        }
        if (!thumb && index && middle && !ring && !pinky) {
            return { label: "2", confidence: 0.92, emoji: "🔢" };
        }
        if (!thumb && index && !middle && !ring && !pinky) {
            return { label: "1", confidence: 0.92, emoji: "🔢" };
        }
        if (g.pinchThumbIndex < 0.36 && !middle && !ring && !pinky) {
            return { label: "0", confidence: 0.88, emoji: "🔢" };
        }
        return null;
    }

    class SignRecognitionEngine {
        constructor({ videoEl, canvasEl, onDetection, onHandsCount, onError }) {
            this.videoEl = videoEl;
            this.canvasEl = canvasEl;
            this.ctx = canvasEl.getContext("2d");
            this.onDetection = onDetection || (() => {});
            this.onHandsCount = onHandsCount || (() => {});
            this.onError = onError || (() => {});

            this.mode = "words";
            this.mirrored = true;
            this.running = false;
            this.stream = null;
            this.hands = null;
            this.rafId = null;
            this.isProcessingFrame = false;

            this.latestLandmarks = null;
            this.customSigns = this._loadCustomSigns();
            this.captureSession = null;
        }

        setMode(mode) {
            this.mode = mode;
        }

        setMirrored(mirrored) {
            this.mirrored = Boolean(mirrored);
        }

        _loadCustomSigns() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_SIGNS);
                return raw ? JSON.parse(raw) : {};
            } catch {
                return {};
            }
        }

        _saveCustomSigns() {
            try {
                localStorage.setItem(STORAGE_KEY_CUSTOM_SIGNS, JSON.stringify(this.customSigns));
            } catch {
                // Ignore quota errors
            }
        }

        getCustomSignLabels() {
            return Object.keys(this.customSigns).map((label) => ({
                label,
                samples: this.customSigns[label].length,
            }));
        }

        deleteCustomSign(label) {
            delete this.customSigns[label];
            this._saveCustomSigns();
        }

        startTrainingCapture(label, targetSamples = 15, onProgress, onDone) {
            const cleanLabel = (label || "").trim().toUpperCase();
            if (!cleanLabel) return false;
            this.captureSession = {
                label: cleanLabel,
                targetSamples,
                samples: [],
                onProgress: onProgress || (() => {}),
                onDone: onDone || (() => {}),
            };
            return true;
        }

        _classifyCustom(landmarks) {
            const labels = Object.keys(this.customSigns);
            if (!labels.length || !landmarks) return null;

            const vec = extractFeatureVector(landmarks);
            const candidates = [];

            for (const label of labels) {
                for (const sample of this.customSigns[label]) {
                    const d = vectorDistance(vec, sample);
                    candidates.push({ label, dist: d });
                }
            }

            candidates.sort((a, b) => a.dist - b.dist);
            const topK = candidates.slice(0, 3);
            if (!topK.length || topK[0].dist > 0.34) return null;

            const votes = {};
            topK.forEach((c) => {
                votes[c.label] = (votes[c.label] || 0) + 1 / Math.max(0.05, c.dist);
            });
            const bestLabel = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
            const conf = Math.max(0.7, Math.min(0.99, 1 - topK[0].dist * 1.4));
            return {
                label: bestLabel,
                confidence: conf,
                emoji: SIGN_EMOJIS[bestLabel] || "✨",
                isCustom: true,
            };
        }

        async startCamera() {
            if (this.running) return;

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error(
                    global.isSecureContext === false
                        ? "Camera requires localhost or 127.0.0.1 (current URL is not a secure context)."
                        : "Camera access is not supported in this browser."
                );
            }
            if (typeof global.Hands !== "function") {
                throw new Error("MediaPipe Hands AI library did not load. Check internet connection or use Quick Sign Simulator.");
            }

            this.stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
                audio: false,
            });
            this.videoEl.srcObject = this.stream;
            await this.videoEl.play();

            try {
                if (!this.hands) {
                    this.hands = new global.Hands({
                        locateFile: (file) =>
                            `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`,
                    });
                    this.hands.setOptions({
                        maxNumHands: 2,
                        modelComplexity: 1,
                        minDetectionConfidence: 0.65,
                        minTrackingConfidence: 0.6,
                    });
                    this.hands.onResults((results) => this._onHandsResults(results));
                    if (typeof this.hands.initialize === "function") {
                        await this.hands.initialize();
                    }
                }
            } catch (err) {
                this.stopCamera();
                throw new Error("Failed to initialize AI hand model: " + (err && err.message ? err.message : err));
            }

            this.running = true;
            this._loop();
        }

        stopCamera() {
            this.running = false;
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            if (this.stream) {
                this.stream.getTracks().forEach((t) => t.stop());
                this.stream = null;
            }
            this.videoEl.srcObject = null;
            this.latestLandmarks = null;
            this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
            this.onHandsCount(0);
        }

        _loop() {
            if (!this.running) return;
            if (this.videoEl.readyState >= 2 && !this.isProcessingFrame) {
                this.isProcessingFrame = true;
                this.hands
                    .send({ image: this.videoEl })
                    .catch((err) => this.onError(err))
                    .finally(() => {
                        this.isProcessingFrame = false;
                    });
            }
            this.rafId = requestAnimationFrame(() => this._loop());
        }

        _onHandsResults(results) {
            const w = this.canvasEl.width;
            const h = this.canvasEl.height;
            const ctx = this.ctx;

            ctx.save();
            ctx.clearRect(0, 0, w, h);

            if (this.mirrored) {
                ctx.translate(w, 0);
                ctx.scale(-1, 1);
            }

            if (results.image) {
                ctx.drawImage(results.image, 0, 0, w, h);
            }

            const multi = results.multiHandLandmarks || [];
            this.onHandsCount(multi.length);

            if (multi.length > 0) {
                this.latestLandmarks = multi[0];
                multi.forEach((landmarks) => {
                    if (typeof global.drawConnectors === "function" && global.HAND_CONNECTIONS) {
                        global.drawConnectors(ctx, landmarks, global.HAND_CONNECTIONS, {
                            color: "#2dd4bf",
                            lineWidth: 3,
                        });
                    }
                    if (typeof global.drawLandmarks === "function") {
                        global.drawLandmarks(ctx, landmarks, {
                            color: "#818cf8",
                            fillColor: "#f8fafc",
                            lineWidth: 1,
                            radius: 3.5,
                        });
                    } else {
                        ctx.fillStyle = "#2dd4bf";
                        landmarks.forEach((pt) => {
                            ctx.beginPath();
                            ctx.arc(pt.x * w, pt.y * h, 4, 0, Math.PI * 2);
                            ctx.fill();
                        });
                    }
                });
            } else {
                this.latestLandmarks = null;
            }
            ctx.restore();

            // Handle custom sign sample capture if active
            if (this.captureSession && this.latestLandmarks) {
                this.captureSession.samples.push(extractFeatureVector(this.latestLandmarks));
                const count = this.captureSession.samples.length;
                this.captureSession.onProgress(count, this.captureSession.targetSamples);

                if (count >= this.captureSession.targetSamples) {
                    const { label, samples, onDone } = this.captureSession;
                    this.customSigns[label] = samples;
                    this._saveCustomSigns();
                    this.captureSession = null;
                    onDone(label, samples.length);
                }
            }

            // Run AI sign classification
            if (!multi.length) {
                this.onDetection(null);
                return;
            }

            const customMatch = this._classifyCustom(multi[0]);
            if (customMatch) {
                this.onDetection(customMatch);
                return;
            }

            let detection = null;
            if (this.mode === "words") {
                detection = classifyWords(multi);
            } else if (this.mode === "alphabet") {
                detection = classifyAlphabet(multi);
            } else if (this.mode === "numbers") {
                detection = classifyNumbers(multi);
            }
            this.onDetection(detection);
        }
    }

    global.SignBridgeEngine = {
        SIGN_EMOJIS,
        SignRecognitionEngine,
    };
})(window);
