/**
 * Configuration Manager
 * Centralized configuration with environment-based settings
 */

import dotenv from 'dotenv';
import { z } from 'zod';

// Load environment variables
dotenv.config();

// Configuration schema with validation
const ConfigSchema = z.object({
    // Server
    port: z.number().default(3000),
    nodeEnv: z.enum(['development', 'staging', 'production']).default('development'),

    // LLM Provider
    llm: z.object({
        provider: z.enum(['gemini', 'ollama']).default('gemini'),
        gemini: z.object({
            apiKey: z.string().optional(),
            model: z.string().default('gemini-2.0-flash-exp'),
        }),
        ollama: z.object({
            baseUrl: z.string().default('http://localhost:11434'),
            model: z.string().default('llama3.2'),
        }),
    }),

    // Image Provider
    image: z.object({
        provider: z.enum(['gemini', 'ollama', 'huggingface']).default('gemini'),
        gemini: z.object({
            model: z.string().default('imagen-3.0-generate-002'),
        }),
        ollama: z.object({
            model: z.string().default('qwen2-vl:7b'),
        }),
        huggingface: z.object({
            apiKey: z.string().optional(),
            model: z.string().default('black-forest-labs/FLUX.1-schnell'),
        }),
        style: z.enum([
            'children_book',
            'cartoon',
            'watercolor',
            'digital_art',
            'pencil_sketch',
            'vibrant_illustration',
        ]).default('children_book'),
        safetyLevel: z.enum(['strict', 'moderate', 'none']).default('strict'),
    }),

    // TTS Provider
    tts: z.object({
        provider: z.enum(['edge', 'coqui']).default('edge'),
        voice: z.string().default('en-US-AnaNeural'),
        pythonPath: z.string().default('python'),
        sarvam: z.object({
            apiKey: z.string().optional(),
        }),
    }),

    // Cache
    cache: z.object({
        provider: z.enum(['redis', 'memory']).default('memory'),
        redis: z.object({
            url: z.string().default('redis://localhost:6379'),
        }),
        ttl: z.number().default(2592000), // 30 days
        enabled: z.boolean().default(true),
    }),

    // Storage
    storage: z.object({
        provider: z.enum(['local', 's3']).default('local'),
        localPath: z.string().default('./storage'),
    }),

    // Safety
    safety: z.object({
        level: z.enum(['strict', 'moderate', 'relaxed']).default('strict'),
        autoRegenerate: z.boolean().default(true),
    }),

    // Analytics
    analytics: z.object({
        enabled: z.boolean().default(true),
        sampleRate: z.number().min(0).max(1).default(1.0),
    }),

    // Logging
    logLevel: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
});

export type AppConfig = z.infer<typeof ConfigSchema>;

// Parse configuration from environment
function parseConfig(): AppConfig {
    return ConfigSchema.parse({
        port: parseInt(process.env.PORT || '3000', 10),
        nodeEnv: process.env.NODE_ENV || 'development',

        llm: {
            provider: process.env.LLM_PROVIDER || 'gemini',
            gemini: {
                apiKey: process.env.GEMINI_API_KEY,
                model: process.env.GEMINI_MODEL || 'gemini-2.0-flash-exp',
            },
            ollama: {
                baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
                model: process.env.OLLAMA_MODEL || 'llama3.2',
            },
        },

        image: {
            provider: process.env.IMAGE_PROVIDER || 'gemini',
            gemini: {
                model: process.env.GEMINI_IMAGE_MODEL || 'imagen-3.0-generate-002',
            },
            ollama: {
                model: process.env.OLLAMA_IMAGE_MODEL || 'qwen3-vl:8b',
            },
            huggingface: {
                apiKey: process.env.HUGGINGFACE_API_KEY,
                model: process.env.HUGGINGFACE_IMAGE_MODEL || 'black-forest-labs/FLUX.1-schnell',
            },
            style: process.env.IMAGE_STYLE || 'children_book',
            safetyLevel: process.env.IMAGE_SAFETY_LEVEL || 'strict',
        },

        tts: {
            provider: process.env.TTS_PROVIDER || 'edge',
            voice: process.env.EDGE_TTS_VOICE || 'en-US-AnaNeural',
            pythonPath: process.env.PYTHON_PATH || 'python',
            sarvam: {
                apiKey: process.env.SARVAM_API_KEY,
            },
        },

        cache: {
            provider: process.env.CACHE_PROVIDER || 'memory',
            redis: {
                url: process.env.REDIS_URL || 'redis://localhost:6379',
            },
            ttl: parseInt(process.env.CACHE_TTL || '2592000', 10),
            enabled: process.env.CACHE_ENABLED !== 'false',
        },

        storage: {
            provider: process.env.STORAGE_PROVIDER || 'local',
            localPath: process.env.STORAGE_PATH || './storage',
        },

        safety: {
            level: process.env.SAFETY_LEVEL || 'strict',
            autoRegenerate: process.env.AUTO_REGENERATE_UNSAFE !== 'false',
        },

        analytics: {
            enabled: process.env.ANALYTICS_ENABLED !== 'false',
            sampleRate: parseFloat(process.env.ANALYTICS_SAMPLE_RATE || '1.0'),
        },

        logLevel: process.env.LOG_LEVEL || 'info',
    });
}

// Singleton configuration instance
let configInstance: AppConfig | null = null;

export function getConfig(): AppConfig {
    if (!configInstance) {
        configInstance = parseConfig();
    }
    return configInstance;
}

// Allow config reset for testing
export function resetConfig(): void {
    configInstance = null;
}

// Validate required configuration
export function validateConfig(): string[] {
    const errors: string[] = [];
    const config = getConfig();

    // Check LLM provider requirements
    if (config.llm.provider === 'gemini' && !config.llm.gemini.apiKey) {
        errors.push('GEMINI_API_KEY is required when using Gemini LLM provider');
    }

    // Check image provider requirements
    if (config.image.provider === 'gemini' && !config.llm.gemini.apiKey) {
        errors.push('GEMINI_API_KEY is required when using Gemini Image provider');
    }

    return errors;
}
