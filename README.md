# Bakeemoji 🎨✨

An AI-powered children's storytelling engine that generates personalized, educational stories from emoji input — with **multilingual support** (English, Hindi, Hinglish), **AI illustrations**, **voice narration with karaoke highlighting**, and **emotional intelligence features**.

---

## ✨ Features

### Core
- **Emoji-to-Story**: Turn any combination of emojis into engaging children's stories
- **AI Illustrations**: Automatic image generation for each story segment (Hugging Face FLUX / Gemini Imagen)
- **Voice Narration**: Edge TTS / Sarvam AI with word-level timestamps for karaoke-style highlighting
- **Age-Appropriate Content**: Safety checks ensure all content is suitable for children (3-5, 6-8, 9-12)
- **Caching**: In-memory caching for fast repeated story retrieval

### Phase 3: Cultural Intelligence
- **Multilingual Stories**: Generate stories in **English**, **Hindi** (Devanagari), or **Hinglish** (Roman script mix)
- **Indian Art Styles**: 7 art style options (Warli, Madhubani, Pattachitra, Mughal Miniature, etc.)
- **Cultural Themes**: "Indian Mythology" and "Festival Magic" story themes
- **Emotion Selection**: Children pick the hero's starting emotion before the story
- **Emotion Reflection**: Post-story reflection card for emotional intelligence development
- **Sarvam AI TTS**: Native Hindi/Hinglish voice narration via Sarvam AI

### Story Modes
- **Classic Story**: Linear 4-segment narrative
- **Choose Your Adventure**: Branching story paths
- **Build-a-Story**: Collaborative story building

---

## 🚀 Getting Started

### Prerequisites

| Tool | Version | Required |
|------|---------|----------|
| Node.js | 18+ | ✅ |
| Python | 3.8+ | ✅ (for Edge TTS) |
| Ollama | latest | Optional (local LLM) |
| Supabase Account | — | ✅ (auth & storage) |

### 1. Clone & Install

```bash
git clone https://github.com/MJPL013/Bakeemoji.git
cd Bakeemoji

# Install Node.js dependencies
npm install

# Install Python Edge TTS package
pip install edge-tts
```

### 2. Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Run the SQL setup script in your Supabase SQL Editor:

```sql
-- Copy and paste the contents of public/sql/setup.sql
```

This creates the required tables: `child_profiles`, `stories`, and related schemas.

3. In your Supabase project dashboard, copy:
   - **Project URL** (e.g. `https://xxxxx.supabase.co`)
   - **Anon/Public Key**

4. Update `public/js/supabase-client.js` with your credentials:
```javascript
const SUPABASE_URL = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key';
```

### 3. Environment Configuration

Copy and edit the `.env` file in the project root:

```env
# =====================
# SERVER
# =====================
PORT=3000
NODE_ENV=development

# =====================
# LLM PROVIDER
# =====================
# Options: "gemini" | "ollama"
LLM_PROVIDER=ollama

# Gemini (cloud)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-flash-latest

# Ollama (local) — requires Ollama running on localhost
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2

# =====================
# IMAGE GENERATION
# =====================
# Options: "huggingface" | "gemini"
IMAGE_PROVIDER=huggingface

HUGGINGFACE_API_KEY=your_hf_api_key
HUGGINGFACE_IMAGE_MODEL=black-forest-labs/FLUX.1-schnell

# =====================
# TEXT-TO-SPEECH
# =====================
# Options: "edge" | "coqui"
TTS_PROVIDER=edge
EDGE_TTS_VOICE=en-GB-MaisieNeural

# Sarvam AI (Hindi/Hinglish TTS)
SARVAM_API_KEY=your_sarvam_api_key
# Get your key from https://sarvam.ai

# =====================
# CACHE & STORAGE
# =====================
CACHE_PROVIDER=memory
STORAGE_PROVIDER=local
STORAGE_PATH=./storage

# =====================
# SAFETY
# =====================
SAFETY_LEVEL=strict
AUTO_REGENERATE_UNSAFE=true
LOG_LEVEL=info
```

### 4. Run the Application

```bash
# If using Ollama, start it first
ollama run llama3.2:latest

# Development mode (hot reload)
npm run dev

# Production build
npm run build
npm start
```

The app will be available at **http://localhost:3000**

---

## 🗂️ Project Structure

```
Bakeemoji/
├── public/                    # Frontend (vanilla HTML/CSS/JS)
│   ├── index.html             # Landing page
│   ├── login.html             # Authentication
│   ├── signup.html            # Registration
│   ├── onboarding.html        # Child profile setup + language selection
│   ├── home.html              # Dashboard
│   ├── select-profile.html    # Multi-child profile selector
│   ├── profile.html           # Profile management
│   ├── create-story.html      # Story kitchen (emoji + theme + emotion + art style)
│   ├── story.html             # Story reader with audio player
│   ├── css/
│   │   ├── main.css           # Design system & base styles
│   │   └── components.css     # Component styles (Phase 3 additions)
│   ├── js/
│   │   ├── auth.js            # Authentication & session management
│   │   ├── story.js           # Story rendering & audio player with karaoke
│   │   ├── profile.js         # Profile CRUD
│   │   ├── supabase-client.js # Supabase connection
│   │   └── word-garden.js     # Vocabulary garden feature
│   └── sql/
│       └── setup.sql          # Supabase schema
│
├── src/                       # Backend (TypeScript)
│   ├── api/
│   │   └── server.ts          # Express server & API routes
│   ├── application/
│   │   └── pipeline/          # Story generation pipeline
│   │       ├── StoryGenerationPipeline.ts
│   │       └── steps/
│   │           ├── LLMGenerationStep.ts      # Story text generation
│   │           ├── SafetyCheckStep.ts        # Content safety filtering
│   │           ├── ImageGenerationStep.ts    # AI illustration generation
│   │           └── AudioGenerationStep.ts    # TTS narration + timestamps
│   ├── domain/
│   │   ├── entities/Story.ts                 # Core types
│   │   └── interfaces/                       # Provider contracts
│   └── infrastructure/
│       ├── providers/
│       │   ├── GeminiLLMProvider.ts           # Google Gemini
│       │   ├── OllamaLLMProvider.ts           # Local Ollama
│       │   ├── EdgeTTSProvider.ts             # Microsoft Edge TTS
│       │   ├── SarvamTTSProvider.ts           # Sarvam AI Hindi TTS
│       │   └── HuggingFaceImageProvider.ts    # HF image generation
│       ├── config/
│       │   ├── ConfigurationManager.ts
│       │   └── ProviderFactory.ts
│       ├── cache/MemoryCache.ts
│       └── logging/logger.ts
│
├── .env                       # Environment configuration
├── package.json
└── tsconfig.json
```

---

## 📡 API Endpoints

### Story Generation
```http
POST /api/stories/generate
Content-Type: application/json

{
  "emojis": ["🦁", "🎈", "🌈"],
  "theme": "friendship",
  "ageGroup": "6-8",
  "storyLanguage": "hindi"
}
```

### Story Retrieval
```http
GET /api/stories/:storyId
GET /api/stories/:storyId/metadata
GET /api/stories/:storyId/segments
GET /api/stories/:storyId/vocabulary
GET /api/stories/:storyId/audio
```

---

## 🔧 Provider Options

### LLM Providers

| Provider | Model | Best For |
|----------|-------|----------|
| Gemini | gemini-flash-latest | Fast, high quality, reliable JSON |
| Ollama | llama3.2 | Privacy, offline use |
| Ollama | qwen3:8b | Strong multilingual |

### Image Providers

| Provider | Model | Notes |
|----------|-------|-------|
| Hugging Face | FLUX.1-schnell | Free tier (limited monthly credits) |
| Gemini | imagen-3.0-generate-002 | High quality, requires API key |

### TTS Providers

| Provider | Voice | Language | Notes |
|----------|-------|----------|-------|
| Edge TTS | en-GB-MaisieNeural | English | Free, child voice |
| Edge TTS | en-US-AnaNeural | English | Free, young female |
| Edge TTS | hi-IN-SwaraNeural | Hindi | Free, fallback for Hindi |
| Sarvam AI | anushka | Hindi/Hinglish | Best quality Indian TTS |
| Sarvam AI | abhilash | Hindi | Male voice |

---

## 🛡️ Safety

All generated content passes through:
1. LLM safety instructions in system prompt
2. Post-generation content filtering (`SafetyCheckStep`)
3. Age-appropriate vocabulary checks
4. Automatic sanitization of flagged words

---

## ⚠️ Known Issues & Limitations

| Issue | Status | Workaround |
|-------|--------|------------|
| HuggingFace monthly credits deplete | Known | Switch to `IMAGE_PROVIDER=gemini` |
| Sarvam TTS word timestamps are approximate | Known | API doesn't provide word-level timing; uses estimated offsets |
| Hinglish story quality varies with local LLM | Known | Use Gemini for better Hinglish generation |
| WAV audio files are larger than MP3 | Known | Consider adding server-side WAV→MP3 conversion |
| Gemini fallback temporarily disabled | Intentional | Re-enable in `ProviderFactory.ts` when needed |

---

## 🧑‍💻 Development

```bash
# Run dev server with hot reload
npm run dev

# Run tests
npm test

# Lint
npm run lint

# Build for production
npm run build
```

---

## 📄 License

MIT

---

Built with ❤️ for young storytellers everywhere 🌟
