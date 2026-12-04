# SignBridge AI — Two-Way Voice ⇄ Sign Language Communication Mediator

An AI-powered web application that bridges communication between **hearing/speaking people** and **Deaf / hard-of-hearing / speech-impaired (mute) individuals** in real time.

## Features

### 1. Hearing Person → Deaf Person (Voice → Text + Animated Sign Language)
- **Live Speech-to-Text** via Web Speech API across 11 languages (`English`, `Telugu`, `Hindi`, `Tamil`, `Kannada`, `Malayalam`, `Marathi`, `Bengali`, `Spanish`, `French`, `Arabic`).
- **Accessible Live Captions** with optional automatic translation into the Deaf reader's preferred language and a **High-Contrast Accessibility Mode**.
- **Articulated 5-Finger Sign Language Avatar** (`frontend/js/sign-avatar.js`) that converts spoken sentences into Sign Language Gloss and animates word signs + A–Z fingerspelling in real time.

### 2. Deaf / Mute Person → Hearing Person (Webcam Hand Sign Recognition → Text + Mother-Tongue Voice)
- **Real-Time 21-Keypoint Hand Tracking** powered by **MediaPipe Hands** (`frontend/js/sign-engine.js`).
- **3 Built-In AI Recognition Modes**:
  - **Smart Signs & Words**: `HELLO`, `YES`, `NO`, `HELP`, `WATER`, `OKAY`, `STOP`, `WAIT`, `PEACE`, `I LOVE YOU`, `CALL ME`, `THANK YOU` (two-hand Namaste), `ME`, `YOU`.
  - **A–Z Fingerspelling** & **0–9 Numbers**.
- **Teach AI Custom Signs (In-Browser KNN)**: Capture 15 camera samples for any custom/regional ISL gesture and recognize it immediately (`localStorage` persisted).
- **Mother-Tongue Translation & Voice Output**: Converts recognized signs into natural sentences and speaks them aloud in the listener's mother tongue (Telugu, Hindi, Tamil, English, etc.).
- **Quick Sign Simulator**: Instant fallback controls for testing without a camera.

## Project Structure

```text
e:\dtr\
├── ai-services/
│   ├── server.py            # Local HTTP + JSON AI API server (serves frontend on port 8000)
│   ├── sign_translator.py   # Multi-language phrasebook, Gemini/MyMemory translation, sign gloss
│   ├── speech_to_text.py    # Speech-to-gloss pipeline module
│   └── test_bridge.py       # Python unit tests
├── frontend/
│   ├── index.html           # Main two-way mediator UI
│   ├── styles.css           # Responsive dark & high-contrast accessible styles
│   └── js/
│       ├── translator.js    # Translation + mother-tongue SpeechSynthesis engine
│       ├── sign-avatar.js   # Articulated 2D hand kinematics & fingerspelling player
│       ├── sign-engine.js   # MediaPipe 21-landmark classifier + KNN custom trainer
│       └── app.js           # Application controller & shared conversation bridge
├── requirements.txt
└── start.bat                # One-click Windows launcher
```

## Running the Project

1. Double-click `start.bat` (or run `.\venv\Scripts\python.exe ai-services\server.py`).
2. Open **http://localhost:8000** in Google Chrome or Microsoft Edge (recommended for microphone and webcam permissions).
3. *(Optional)* Create a `.env` file with `GEMINI_API_KEY=your_key_here` or enter your key inside **⚙️ Settings** in the web UI for AI-enhanced sentence polishing and translation.
