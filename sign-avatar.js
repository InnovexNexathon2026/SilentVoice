/**
 * SignBridge AI - Articulated Hand Sign Language Visualizer
 * Renders smooth interpolated 5-finger anatomical handshapes & motion cues
 * for core ASL/ISL words, emergency phrases, numbers (0-9), and A-Z fingerspelling.
 */
(function (global) {
    // Pose schema:
    // curls: [thumb, index, middle, ring, pinky] where 0 = straight, 1 = curled fist
    // spread: finger splay factor (0..1)
    // wristAngle: radians (-0.8..0.8)
    // thumbAcross: 0..1 (tucked across palm)
    // motion: 'none' | 'wave' | 'nod' | 'shake' | 'tapChin' | 'pulse' | 'circle'
    const WORD_SIGNS = {
        "HELLO": {
            emoji: "👋",
            badge: "Open Palm Wave",
            hint: "Raise open hand and wave gently side to side",
            curls: [0.05, 0.02, 0.02, 0.02, 0.02],
            spread: 0.75,
            wristAngle: 0.05,
            thumbAcross: 0.1,
            motion: "wave",
        },
        "YES": {
            emoji: "👍",
            badge: "Thumbs Up / Fist Nod",
            hint: "Thumb raised or closed fist nodding up and down",
            curls: [0.0, 0.95, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: -0.25,
            thumbAcross: 0.0,
            motion: "nod",
        },
        "NO": {
            emoji: "👎",
            badge: "Thumbs Down / Shake",
            hint: "Thumb down or index-middle tap closing toward thumb",
            curls: [0.0, 0.95, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: 2.8,
            thumbAcross: 0.0,
            motion: "shake",
        },
        "HELP": {
            emoji: "✊",
            badge: "Support Fist Lift",
            hint: "Closed fist lifted upward on palm for help",
            curls: [0.65, 0.95, 0.95, 0.95, 0.95],
            spread: 0.1,
            wristAngle: 0.0,
            thumbAcross: 0.65,
            motion: "nod",
        },
        "WATER": {
            emoji: "💧",
            badge: "W-Hand Sign",
            hint: "Form 'W' (3 fingers up) and tap near chin/lips",
            curls: [0.8, 0.02, 0.02, 0.02, 0.95],
            spread: 0.65,
            wristAngle: 0.0,
            thumbAcross: 0.7,
            motion: "tapChin",
        },
        "FOOD": {
            emoji: "🍽️",
            badge: "Pinched Fingers to Mouth",
            hint: "Bring pinched fingertips toward mouth twice",
            curls: [0.45, 0.55, 0.55, 0.65, 0.7],
            spread: 0.05,
            wristAngle: -0.2,
            thumbAcross: 0.5,
            motion: "tapChin",
        },
        "DOCTOR": {
            emoji: "🏥",
            badge: "Pulse Tap",
            hint: "Tap wrist pulse area gently twice",
            curls: [0.35, 0.15, 0.15, 0.85, 0.9],
            spread: 0.15,
            wristAngle: -0.35,
            thumbAcross: 0.3,
            motion: "pulse",
        },
        "THANK YOU": {
            emoji: "🙏",
            badge: "Flat Hand Forward",
            hint: "Touch chin with flat fingers and move hand outward",
            curls: [0.1, 0.03, 0.03, 0.03, 0.03],
            spread: 0.1,
            wristAngle: -0.15,
            thumbAcross: 0.15,
            motion: "tapChin",
        },
        "PLEASE": {
            emoji: "🤲",
            badge: "Open Palm Circle",
            hint: "Flat palm circles gently over chest",
            curls: [0.1, 0.04, 0.04, 0.04, 0.04],
            spread: 0.12,
            wristAngle: 0.1,
            thumbAcross: 0.15,
            motion: "circle",
        },
        "SORRY": {
            emoji: "😔",
            badge: "Fist Circle on Chest",
            hint: "Closed fist makes a gentle circle on chest",
            curls: [0.5, 0.95, 0.95, 0.95, 0.95],
            spread: 0.08,
            wristAngle: 0.0,
            thumbAcross: 0.55,
            motion: "circle",
        },
        "STOP": {
            emoji: "✋",
            badge: "Flat Stop Palm",
            hint: "Hold flat open hand steady facing forward",
            curls: [0.12, 0.02, 0.02, 0.02, 0.02],
            spread: 0.25,
            wristAngle: 0.0,
            thumbAcross: 0.1,
            motion: "pulse",
        },
        "WAIT": {
            emoji: "⏳",
            badge: "Open Fingers Hold",
            hint: "Hold open palms slightly curled upward",
            curls: [0.15, 0.2, 0.2, 0.2, 0.2],
            spread: 0.7,
            wristAngle: 0.12,
            thumbAcross: 0.1,
            motion: "pulse",
        },
        "OKAY": {
            emoji: "👌",
            badge: "O-K Pinch Sign",
            hint: "Touch thumb & index tip; raise other 3 fingers",
            curls: [0.55, 0.62, 0.04, 0.04, 0.04],
            spread: 0.55,
            wristAngle: 0.0,
            thumbAcross: 0.45,
            motion: "pulse",
        },
        "I LOVE YOU": {
            emoji: "🤟",
            badge: "ILY Handshape",
            hint: "Extend thumb, index, and pinky together",
            curls: [0.02, 0.02, 0.95, 0.95, 0.02],
            spread: 0.7,
            wristAngle: 0.0,
            thumbAcross: 0.0,
            motion: "wave",
        },
        "CALL ME": {
            emoji: "🤙",
            badge: "Phone Handshape",
            hint: "Thumb & pinky extended like a phone near ear",
            curls: [0.02, 0.95, 0.95, 0.95, 0.02],
            spread: 0.8,
            wristAngle: -0.25,
            thumbAcross: 0.0,
            motion: "shake",
        },
        "PEACE": {
            emoji: "✌️",
            badge: "V-Sign",
            hint: "Raise index and middle fingers in a V",
            curls: [0.75, 0.02, 0.02, 0.95, 0.95],
            spread: 0.75,
            wristAngle: 0.0,
            thumbAcross: 0.6,
            motion: "pulse",
        },
        "ME": {
            emoji: "☝️",
            badge: "Point Self",
            hint: "Index finger points toward chest",
            curls: [0.75, 0.02, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: 0.45,
            thumbAcross: 0.55,
            motion: "pulse",
        },
        "YOU": {
            emoji: "👉",
            badge: "Point Forward",
            hint: "Index finger points toward the listener",
            curls: [0.75, 0.02, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: -0.45,
            thumbAcross: 0.55,
            motion: "pulse",
        },
        "GOOD": {
            emoji: "👍",
            badge: "Good / Fine",
            hint: "Flat hand moves from chin outward, or thumbs up",
            curls: [0.0, 0.95, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: -0.15,
            thumbAcross: 0.0,
            motion: "nod",
        },
        "NEED": {
            emoji: "👉",
            badge: "Bent Index Hook",
            hint: "Bend index finger downward firmly twice",
            curls: [0.7, 0.48, 0.95, 0.95, 0.95],
            spread: 0.15,
            wristAngle: -0.1,
            thumbAcross: 0.5,
            motion: "nod",
        },
        "HOW": {
            emoji: "🙌",
            badge: "Curved Hands Roll",
            hint: "Curved fingers roll outward together",
            curls: [0.35, 0.35, 0.35, 0.35, 0.35],
            spread: 0.3,
            wristAngle: 0.2,
            thumbAcross: 0.2,
            motion: "circle",
        },
        "PAIN": {
            emoji: "⚡",
            badge: "Index Jab Sign",
            hint: "Point index fingers toward area of discomfort",
            curls: [0.75, 0.05, 0.95, 0.95, 0.95],
            spread: 0.2,
            wristAngle: 0.25,
            thumbAcross: 0.5,
            motion: "shake",
        },
    };

    // Fingerspelling A-Z + 0-9 handshapes
    const LETTER_POSES = {
        A: { curls: [0.05, 0.95, 0.95, 0.95, 0.95], spread: 0.15, wristAngle: 0.0, thumbAcross: 0.1 },
        B: { curls: [0.75, 0.02, 0.02, 0.02, 0.02], spread: 0.08, wristAngle: 0.0, thumbAcross: 0.75 },
        C: { curls: [0.35, 0.42, 0.42, 0.42, 0.42], spread: 0.2, wristAngle: -0.25, thumbAcross: 0.2 },
        D: { curls: [0.65, 0.02, 0.85, 0.85, 0.85], spread: 0.2, wristAngle: 0.0, thumbAcross: 0.55 },
        E: { curls: [0.82, 0.75, 0.75, 0.75, 0.75], spread: 0.1, wristAngle: 0.0, thumbAcross: 0.8 },
        F: { curls: [0.55, 0.62, 0.03, 0.03, 0.03], spread: 0.55, wristAngle: 0.0, thumbAcross: 0.45 },
        G: { curls: [0.25, 0.05, 0.95, 0.95, 0.95], spread: 0.2, wristAngle: 1.25, thumbAcross: 0.1 },
        H: { curls: [0.6, 0.05, 0.05, 0.95, 0.95], spread: 0.1, wristAngle: 1.25, thumbAcross: 0.5 },
        I: { curls: [0.75, 0.95, 0.95, 0.95, 0.02], spread: 0.2, wristAngle: 0.0, thumbAcross: 0.7 },
        J: { curls: [0.75, 0.95, 0.95, 0.95, 0.02], spread: 0.2, wristAngle: 0.25, thumbAcross: 0.7, motion: "circle" },
        K: { curls: [0.3, 0.03, 0.08, 0.95, 0.95], spread: 0.65, wristAngle: 0.0, thumbAcross: 0.4 },
        L: { curls: [0.02, 0.02, 0.95, 0.95, 0.95], spread: 0.7, wristAngle: 0.0, thumbAcross: 0.0 },
        M: { curls: [0.85, 0.88, 0.88, 0.88, 0.95], spread: 0.08, wristAngle: 0.0, thumbAcross: 0.85 },
        N: { curls: [0.8, 0.85, 0.85, 0.95, 0.95], spread: 0.08, wristAngle: 0.0, thumbAcross: 0.75 },
        O: { curls: [0.55, 0.62, 0.62, 0.65, 0.65], spread: 0.06, wristAngle: -0.15, thumbAcross: 0.45 },
        P: { curls: [0.35, 0.05, 0.2, 0.95, 0.95], spread: 0.5, wristAngle: 2.35, thumbAcross: 0.4 },
        Q: { curls: [0.25, 0.1, 0.95, 0.95, 0.95], spread: 0.3, wristAngle: 2.7, thumbAcross: 0.1 },
        R: { curls: [0.75, 0.05, 0.08, 0.95, 0.95], spread: -0.15, wristAngle: 0.0, thumbAcross: 0.65 },
        S: { curls: [0.65, 0.95, 0.95, 0.95, 0.95], spread: 0.08, wristAngle: 0.0, thumbAcross: 0.75 },
        T: { curls: [0.55, 0.9, 0.95, 0.95, 0.95], spread: 0.1, wristAngle: 0.0, thumbAcross: 0.45 },
        U: { curls: [0.75, 0.02, 0.02, 0.95, 0.95], spread: 0.05, wristAngle: 0.0, thumbAcross: 0.65 },
        V: { curls: [0.75, 0.02, 0.02, 0.95, 0.95], spread: 0.75, wristAngle: 0.0, thumbAcross: 0.65 },
        W: { curls: [0.8, 0.02, 0.02, 0.02, 0.95], spread: 0.65, wristAngle: 0.0, thumbAcross: 0.7 },
        X: { curls: [0.75, 0.45, 0.95, 0.95, 0.95], spread: 0.15, wristAngle: 0.0, thumbAcross: 0.6 },
        Y: { curls: [0.02, 0.95, 0.95, 0.95, 0.02], spread: 0.85, wristAngle: 0.0, thumbAcross: 0.0 },
        Z: { curls: [0.75, 0.02, 0.95, 0.95, 0.95], spread: 0.15, wristAngle: 0.0, thumbAcross: 0.6, motion: "shake" },
        "0": { curls: [0.55, 0.62, 0.62, 0.65, 0.65], spread: 0.06, wristAngle: -0.1, thumbAcross: 0.45 },
        "1": { curls: [0.75, 0.02, 0.95, 0.95, 0.95], spread: 0.2, wristAngle: 0.0, thumbAcross: 0.6 },
        "2": { curls: [0.75, 0.02, 0.02, 0.95, 0.95], spread: 0.7, wristAngle: 0.0, thumbAcross: 0.6 },
        "3": { curls: [0.02, 0.02, 0.02, 0.95, 0.95], spread: 0.65, wristAngle: 0.0, thumbAcross: 0.0 },
        "4": { curls: [0.78, 0.02, 0.02, 0.02, 0.02], spread: 0.55, wristAngle: 0.0, thumbAcross: 0.7 },
        "5": { curls: [0.02, 0.02, 0.02, 0.02, 0.02], spread: 0.75, wristAngle: 0.0, thumbAcross: 0.0 },
        "6": { curls: [0.6, 0.02, 0.02, 0.02, 0.75], spread: 0.5, wristAngle: 0.0, thumbAcross: 0.55 },
        "7": { curls: [0.6, 0.02, 0.02, 0.75, 0.02], spread: 0.5, wristAngle: 0.0, thumbAcross: 0.55 },
        "8": { curls: [0.6, 0.02, 0.75, 0.02, 0.02], spread: 0.5, wristAngle: 0.0, thumbAcross: 0.55 },
        "9": { curls: [0.55, 0.62, 0.02, 0.02, 0.02], spread: 0.5, wristAngle: 0.0, thumbAcross: 0.45 },
    };

    const DEFAULT_POSE = {
        curls: [0.15, 0.12, 0.12, 0.15, 0.18],
        spread: 0.35,
        wristAngle: 0,
        thumbAcross: 0.1,
        motion: "none",
    };

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function drawRoundedRect(ctx, x, y, width, height, radius) {
        if (typeof ctx.roundRect === "function") {
            ctx.beginPath();
            ctx.roundRect(x, y, width, height, radius);
            return;
        }
        const r = Math.min(radius, width / 2, height / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + width - r, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r);
        ctx.lineTo(x + width, y + height - r);
        ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
        ctx.lineTo(x + r, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    class SignAvatarPlayer {
        constructor(canvas, callbacks = {}) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.callbacks = callbacks;

            this.currentPose = {
                curls: [...DEFAULT_POSE.curls],
                spread: DEFAULT_POSE.spread,
                wristAngle: DEFAULT_POSE.wristAngle,
                thumbAcross: DEFAULT_POSE.thumbAcross,
                motion: "none",
            };
            this.targetPose = { ...this.currentPose, curls: [...this.currentPose.curls] };

            this.queue = [];
            this.activeIndex = -1;
            this.speed = 1.0;
            this.stepTimer = null;
            this.animFrame = null;
            this.startTime = performance.now();

            this._startRenderLoop();
        }

        setSpeed(speed) {
            this.speed = Math.max(0.5, Math.min(2.0, Number(speed) || 1.0));
        }

        _buildSequenceFromGloss(glossTokens) {
            const steps = [];
            glossTokens.forEach((token, glossIndex) => {
                const upper = token.toUpperCase().trim();
                if (WORD_SIGNS[upper]) {
                    const sign = WORD_SIGNS[upper];
                    steps.push({
                        glossIndex,
                        label: upper,
                        subBadge: `${sign.emoji} ${sign.badge}`,
                        hint: sign.hint,
                        pose: sign,
                        durationMs: 1350,
                    });
                } else {
                    // Fingerspell word letter-by-letter
                    const chars = upper.replace(/[^A-Z0-9]/g, "").split("");
                    chars.forEach((ch) => {
                        const pose = LETTER_POSES[ch];
                        if (pose) {
                            steps.push({
                                glossIndex,
                                label: `${upper} · [${ch}]`,
                                subBadge: `🔤 Fingerspell "${ch}"`,
                                hint: `Spelling "${upper}" — letter ${ch}`,
                                pose: { ...pose, motion: pose.motion || "pulse" },
                                durationMs: 680,
                            });
                        }
                    });
                }
            });
            return steps;
        }

        playGloss(glossTokens) {
            this.stop();
            if (!glossTokens || !glossTokens.length) return;
            this.queue = this._buildSequenceFromGloss(glossTokens);
            if (!this.queue.length) return;
            this._playStep(0);
        }

        playSingleWord(word) {
            this.playGloss([word]);
        }

        replay() {
            if (this.queue.length > 0) {
                if (this.stepTimer) clearTimeout(this.stepTimer);
                this._playStep(0);
            }
        }

        jumpToGlossIndex(glossIndex) {
            const idx = this.queue.findIndex((s) => s.glossIndex === glossIndex);
            if (idx >= 0) {
                if (this.stepTimer) clearTimeout(this.stepTimer);
                this._playStep(idx);
            }
        }

        stop() {
            if (this.stepTimer) {
                clearTimeout(this.stepTimer);
                this.stepTimer = null;
            }
            this.activeIndex = -1;
        }

        _playStep(index) {
            if (index >= this.queue.length) {
                this.targetPose = {
                    curls: [...DEFAULT_POSE.curls],
                    spread: DEFAULT_POSE.spread,
                    wristAngle: 0,
                    thumbAcross: 0.1,
                    motion: "none",
                };
                if (this.callbacks.onComplete) this.callbacks.onComplete();
                return;
            }

            this.activeIndex = index;
            const step = this.queue[index];
            this.targetPose = {
                curls: [...step.pose.curls],
                spread: step.pose.spread ?? 0.3,
                wristAngle: step.pose.wristAngle ?? 0,
                thumbAcross: step.pose.thumbAcross ?? 0.2,
                motion: step.pose.motion || "none",
            };

            if (this.callbacks.onStep) {
                this.callbacks.onStep(step);
            }

            const delay = Math.round(step.durationMs / this.speed);
            this.stepTimer = setTimeout(() => this._playStep(index + 1), delay);
        }

        _startRenderLoop() {
            const tick = (now) => {
                // Smooth pose interpolation
                const alpha = 0.16;
                for (let i = 0; i < 5; i++) {
                    this.currentPose.curls[i] = lerp(this.currentPose.curls[i], this.targetPose.curls[i], alpha);
                }
                this.currentPose.spread = lerp(this.currentPose.spread, this.targetPose.spread, alpha);
                this.currentPose.wristAngle = lerp(this.currentPose.wristAngle, this.targetPose.wristAngle, alpha);
                this.currentPose.thumbAcross = lerp(this.currentPose.thumbAcross, this.targetPose.thumbAcross, alpha);
                this.currentPose.motion = this.targetPose.motion;

                this._drawHand((now - this.startTime) / 1000);
                this.animFrame = requestAnimationFrame(tick);
            };
            this.animFrame = requestAnimationFrame(tick);
        }

        _drawHand(timeSec) {
            const ctx = this.ctx;
            const w = this.canvas.width;
            const h = this.canvas.height;
            ctx.clearRect(0, 0, w, h);

            // Subtle cyber grid backdrop
            ctx.save();
            ctx.strokeStyle = "rgba(20, 184, 166, 0.08)";
            ctx.lineWidth = 1;
            for (let gx = 24; gx < w; gx += 32) {
                ctx.beginPath();
                ctx.moveTo(gx, 0);
                ctx.lineTo(gx, h);
                ctx.stroke();
            }
            for (let gy = 24; gy < h; gy += 32) {
                ctx.beginPath();
                ctx.moveTo(0, gy);
                ctx.lineTo(w, gy);
                ctx.stroke();
            }
            ctx.restore();

            // Motion offsets
            let offsetX = 0;
            let offsetY = 0;
            let motionAngle = 0;
            const m = this.currentPose.motion;
            if (m === "wave") {
                motionAngle = Math.sin(timeSec * 5.5) * 0.24;
                offsetX = Math.sin(timeSec * 5.5) * 10;
            } else if (m === "nod") {
                offsetY = Math.sin(timeSec * 6.0) * 14;
            } else if (m === "shake") {
                offsetX = Math.sin(timeSec * 7.0) * 14;
            } else if (m === "tapChin") {
                offsetY = Math.sin(timeSec * 5.0) * 10;
                offsetX = Math.cos(timeSec * 5.0) * 6;
            } else if (m === "circle") {
                offsetX = Math.cos(timeSec * 4.2) * 14;
                offsetY = Math.sin(timeSec * 4.2) * 12;
            } else if (m === "pulse") {
                offsetY = Math.sin(timeSec * 3.5) * 5;
            }

            const cx = w * 0.5 + offsetX;
            const cy = h * 0.68 + offsetY;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(this.currentPose.wristAngle + motionAngle);

            // Forearm
            const armGrad = ctx.createLinearGradient(0, 0, 0, 110);
            armGrad.addColorStop(0, "#1e3a4c");
            armGrad.addColorStop(1, "#0f172a");
            ctx.fillStyle = armGrad;
            ctx.strokeStyle = "rgba(45, 212, 191, 0.55)";
            ctx.lineWidth = 2;
            drawRoundedRect(ctx, -24, 16, 48, 95, 16);
            ctx.fill();
            ctx.stroke();

            // Palm polygon (anatomical trapezoid)
            const palmPts = [
                [-26, 18],
                [26, 18],
                [38, -46],
                [14, -56],
                [-14, -56],
                [-36, -42],
            ];
            const palmGrad = ctx.createLinearGradient(-36, -56, 38, 18);
            palmGrad.addColorStop(0, "#14b8a6");
            palmGrad.addColorStop(1, "#0e7490");

            ctx.fillStyle = palmGrad;
            ctx.strokeStyle = "#5eead4";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(palmPts[0][0], palmPts[0][1]);
            for (let i = 1; i < palmPts.length; i++) {
                ctx.lineTo(palmPts[i][0], palmPts[i][1]);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Draw 4 main fingers (index -> pinky)
            const spread = this.currentPose.spread;
            const fingerSpecs = [
                { name: "index", baseX: -28, baseY: -48, angle: -0.22 * spread, len: [30, 22, 18], curl: this.currentPose.curls[1] },
                { name: "middle", baseX: -9, baseY: -54, angle: -0.05 * spread, len: [34, 24, 19], curl: this.currentPose.curls[2] },
                { name: "ring", baseX: 10, baseY: -53, angle: 0.12 * spread, len: [31, 22, 17], curl: this.currentPose.curls[3] },
                { name: "pinky", baseX: 29, baseY: -45, angle: 0.28 * spread, len: [24, 17, 14], curl: this.currentPose.curls[4] },
            ];

            fingerSpecs.forEach((f) => {
                this._drawFinger(ctx, f.baseX, f.baseY, -Math.PI / 2 + f.angle, f.len, f.curl);
            });

            // Draw Thumb
            const thumbCurl = this.currentPose.curls[0];
            const thumbAcross = this.currentPose.thumbAcross;
            const thumbBaseAngle = -Math.PI + 0.55 + thumbAcross * 0.95;
            this._drawFinger(ctx, -31, -8, thumbBaseAngle, [26, 20, 16], thumbCurl, true);

            // Motion indicator arc if active motion
            if (m !== "none") {
                ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(0, -68, 74, Math.PI * 1.15, Math.PI * 1.85);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            ctx.restore();
        }

        _drawFinger(ctx, startX, startY, baseAngle, segLengths, curl, isThumb = false) {
            let x = startX;
            let y = startY;

            const joints = [{ x, y }];
            if (isThumb) {
                // Thumb folds inward across the palm (+x, -y/+y toward palm center)
                const extendedAngle = baseAngle;
                const foldedAngle = -0.15;
                for (let i = 0; i < segLengths.length; i++) {
                    const segAngle = lerp(extendedAngle, foldedAngle + i * 0.35, curl);
                    const len = segLengths[i] * (1 - curl * 0.28);
                    x += Math.cos(segAngle) * len;
                    y += Math.sin(segAngle) * len;
                    joints.push({ x, y });
                }
            } else {
                // Fingers fold downward (+Math.PI / 2) into the palm when curled
                const downAngle = Math.PI / 2;
                const segFactors = [0.75, 1.05, 1.2];
                for (let i = 0; i < segLengths.length; i++) {
                    const t = Math.min(1, curl * segFactors[i]);
                    const segAngle = lerp(baseAngle, downAngle, t);
                    const len = segLengths[i] * (1 - curl * (i === 0 ? 0.58 : 0.42));
                    x += Math.cos(segAngle) * len;
                    y += Math.sin(segAngle) * len;
                    joints.push({ x, y });
                }
            }

            // Draw phalanges
            ctx.lineCap = "round";
            for (let i = 0; i < joints.length - 1; i++) {
                const p1 = joints[i];
                const p2 = joints[i + 1];
                ctx.strokeStyle = "#0f172a";
                ctx.lineWidth = (isThumb ? 15 : 13) - i * 1.5;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();

                ctx.strokeStyle = curl > 0.7 ? "#0d9488" : "#2dd4bf";
                ctx.lineWidth = (isThumb ? 11 : 9.5) - i * 1.2;
                ctx.beginPath();
                ctx.moveTo(p1.x, p1.y);
                ctx.lineTo(p2.x, p2.y);
                ctx.stroke();
            }

            // Draw glowing landmark joints (matches AI 21-point skeleton feel!)
            joints.forEach((pt, idx) => {
                ctx.fillStyle = idx === joints.length - 1 ? "#fef08a" : "#f8fafc";
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, idx === joints.length - 1 ? 4.2 : 3.0, 0, Math.PI * 2);
                ctx.fill();
            });
        }
    }

    global.SignBridgeAvatar = {
        WORD_SIGNS,
        LETTER_POSES,
        SignAvatarPlayer,
    };
})(window);
