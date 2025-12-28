# Bakeemoji 🎨✨

An AI-powered children's storytelling engine that generates personalized, educational stories from emoji input.

## ✨ Features

- **Emoji-to-Story Generation**: Turn any combination of emojis into engaging children's stories
- **Multi-Provider Support**: Choose between Gemini API or local Ollama models (Llama 3.2, Qwen3 8B)
- **AI Illustrations**: Automatic image generation for each story segment
- **Natural Voice Narration**: Edge TTS with word-level timestamps for karaoke highlighting
- **Age-Appropriate Content**: Safety checks ensure content is suitable for all ages
- **Real-Time Progress**: WebSocket updates during generation
- **Caching**: Smart caching for fast repeated story retrieval

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Python 3.8+ (for Edge TTS)
- Ollama (optional, for local LLMs)
- Gemini API key (optional, for cloud generation)

### Installation

```bash
# Clone the repository
cd Bakeemoji

# Install Node.js dependencies
npm install

# Install Python dependencies for Edge TTS
pip install edge_tts

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
# At minimum, set GEMINI_API_KEY or configure Ollama
```

### Configuration

Edit `.env` file:

```env
# Use Gemini (cloud)
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_key_here

# OR use Ollama (local)
LLM_PROVIDER=ollama
OLLAMA_MODEL=llama3.2  # or qwen3:8b

# TTS Configuration
TTS_PROVIDER=edge
EDGE_TTS_VOICE=en-US-AnaNeural
```

### Running

```bash
# Development mode (with hot reload)
npm run dev

# Production mode
npm run build
npm start
```

## 📡 API Endpoints

### Generate Story
```http
POST /api/stories/generate
Content-Type: application/json

{
  "emojis": ["🦁", "🎈", "🌈"],
  "theme": "friendship",
  "ageGroup": "6-8"
}
```

### Get Story
```http
GET /api/stories/:storyId
```

### Lazy Loading Endpoints
```http
GET /api/stories/:storyId/metadata
GET /api/stories/:storyId/segments
GET /api/stories/:storyId/vocabulary
GET /api/stories/:storyId/audio
```

## 🏗️ Architecture

```
src/
├── domain/           # Core business logic
│   ├── entities/     # Story, Segment, Vocabulary types
│   └── interfaces/   # Provider contracts
├── application/      # Use cases and pipeline
│   └── pipeline/     # Story generation steps
├── infrastructure/   # External implementations
│   ├── providers/    # Gemini, Ollama, Edge TTS
│   ├── cache/        # Memory cache
│   ├── config/       # Configuration management
│   └── logging/      # Winston logger
└── api/              # Express server
```

## 🔧 Provider Options

### LLM Providers

| Provider | Model | Best For |
|----------|-------|----------|
| Gemini | gemini-2.0-flash-exp | Fast, high quality |
| Ollama | llama3.2 | Privacy, offline use |
| Ollama | qwen3:8b | Strong multilingual |

### Image Providers

| Provider | Model | Notes |
|----------|-------|-------|
| Gemini | imagen-3.0-generate-002 | High quality, cloud |
| Ollama | qwen2-vl:7b | Local generation (WIP) |

### TTS Providers

| Provider | Voice | Notes |
|----------|-------|-------|
| Edge TTS | en-US-AnaNeural | Free, child voice |
| Edge TTS | en-GB-MaisieNeural | British child accent |
| Coqui TTS | Various | Local, customizable (WIP) |

## 📊 Performance

| Metric | Fresh Generation | Cached |
|--------|-----------------|--------|
| Time | 20-30 seconds | <500ms |
| Cost | ~$0.17 | ~$0.001 |

## 🛡️ Safety

All generated content passes through:
1. LLM safety instructions
2. Post-generation content filtering
3. Age-appropriate vocabulary checks
4. Automatic sanitization of flagged words

## 📝 License

MIT
