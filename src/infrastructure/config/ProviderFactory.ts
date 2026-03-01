/**
 * Provider Factory
 * Creates provider instances based on configuration
 */

import { getConfig } from './ConfigurationManager.js';
import type { ILLMProvider } from '../../domain/interfaces/ILLMProvider.js';
import type { IImageProvider } from '../../domain/interfaces/IImageProvider.js';
import type { ITTSProvider } from '../../domain/interfaces/ITTSProvider.js';
import { GeminiLLMProvider } from '../providers/GeminiLLMProvider.js';
import { OllamaLLMProvider } from '../providers/OllamaLLMProvider.js';
import { GeminiImageProvider } from '../providers/GeminiImageProvider.js';
import { HuggingFaceImageProvider } from '../providers/HuggingFaceImageProvider.js';
import { EdgeTTSProvider } from '../providers/EdgeTTSProvider.js';
import { SarvamTTSProvider } from '../providers/SarvamTTSProvider.js';
import { logger } from '../logging/logger.js';

/**
 * Create the configured LLM provider
 */
export function createLLMProvider(): ILLMProvider {
    const config = getConfig();

    switch (config.llm.provider) {
        case 'gemini':
            if (!config.llm.gemini.apiKey) {
                throw new Error('GEMINI_API_KEY is required for Gemini provider');
            }
            logger.info(`Creating Gemini LLM provider with model: ${config.llm.gemini.model}`);
            return new GeminiLLMProvider(
                config.llm.gemini.apiKey,
                config.llm.gemini.model
            );

        case 'ollama':
            logger.info(`Creating Ollama LLM provider with model: ${config.llm.ollama.model}`);
            return new OllamaLLMProvider(
                config.llm.ollama.baseUrl,
                config.llm.ollama.model
            );

        default:
            throw new Error(`Unknown LLM provider: ${config.llm.provider}`);
    }
}

/**
 * Create the configured image provider
 */
export function createImageProvider(): IImageProvider {
    const config = getConfig();

    switch (config.image.provider) {
        case 'gemini':
            if (!config.llm.gemini.apiKey) {
                throw new Error('GEMINI_API_KEY is required for Gemini Image provider');
            }
            logger.info('Creating Gemini Image provider');
            return new GeminiImageProvider(config.llm.gemini.apiKey);

        case 'ollama':
            // TODO: Implement Ollama vision model for image generation
            // For now, fall back to placeholder
            logger.warn('Ollama image generation not fully implemented, using placeholder');
            return new GeminiImageProvider(config.llm.gemini.apiKey || 'placeholder');

        case 'huggingface':
            if (!config.image.huggingface.apiKey) {
                throw new Error('HUGGINGFACE_API_KEY is required for Hugging Face Image provider');
            }
            logger.info(`Creating Hugging Face Image provider with model: ${config.image.huggingface.model}`);
            return new HuggingFaceImageProvider(
                config.image.huggingface.apiKey,
                config.image.huggingface.model
            );

        default:
            throw new Error(`Unknown image provider: ${config.image.provider}`);
    }
}

/**
 * Create the configured TTS provider
 */
export function createTTSProvider(): ITTSProvider {
    const config = getConfig();

    switch (config.tts.provider) {
        case 'edge':
            logger.info(`Creating Edge TTS provider with voice: ${config.tts.voice}`);
            return new EdgeTTSProvider('./temp', config.tts.pythonPath);

        case 'coqui':
            // TODO: Implement Coqui TTS provider
            logger.warn('Coqui TTS not implemented, falling back to Edge TTS');
            return new EdgeTTSProvider('./temp', config.tts.pythonPath);

        default:
            throw new Error(`Unknown TTS provider: ${config.tts.provider}`);
    }
}

/**
 * Create Sarvam AI TTS provider for Indian languages
 */
export function createSarvamTTSProvider(): ITTSProvider | null {
    const config = getConfig();
    const apiKey = config.tts.sarvam?.apiKey;

    if (!apiKey || apiKey === 'your_sarvam_api_key_here') {
        logger.warn('Sarvam API key not configured — Hindi/Hinglish TTS will fall back to Edge TTS');
        return null;
    }

    logger.info('Creating Sarvam AI TTS provider for Indian languages');
    return new SarvamTTSProvider(apiKey);
}

/**
 * Create a fallback LLM provider (for retry logic)
 */
export function createFallbackLLMProvider(): ILLMProvider | null {
    const config = getConfig();

    // If using Gemini, fallback to Ollama; if using Ollama, no fallback
    if (config.llm.provider === 'gemini') {
        try {
            logger.info('Creating Ollama as fallback LLM provider');
            return new OllamaLLMProvider(
                config.llm.ollama.baseUrl,
                config.llm.ollama.model
            );
        } catch {
            return null;
        }
    }

    // If using Ollama and have Gemini key, use Gemini as fallback
    // TEMPORARILY DISABLED for local testing
    // if (config.llm.provider === 'ollama' && config.llm.gemini.apiKey) {
    //     logger.info('Creating Gemini as fallback LLM provider');
    //     return new GeminiLLMProvider(
    //         config.llm.gemini.apiKey,
    //         config.llm.gemini.model
    //     );
    // }

    return null;
}
