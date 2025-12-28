/**
 * Ollama LLM Provider Implementation
 * Supports Llama 3.2, Qwen3 8B, and other local models
 */

import axios, { AxiosInstance } from 'axios';
import type {
    ILLMProvider,
    LLMMessage,
    LLMCompletionOptions,
    LLMCompletionResult,
    LLMStreamChunk
} from '../../domain/interfaces/ILLMProvider.js';
import { logger } from '../logging/logger.js';

interface OllamaGenerateResponse {
    model: string;
    response: string;
    done: boolean;
    context?: number[];
    total_duration?: number;
    load_duration?: number;
    prompt_eval_count?: number;
    prompt_eval_duration?: number;
    eval_count?: number;
    eval_duration?: number;
}

interface OllamaChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

interface OllamaChatResponse {
    model: string;
    message: OllamaChatMessage;
    done: boolean;
    total_duration?: number;
    prompt_eval_count?: number;
    eval_count?: number;
}

export class OllamaLLMProvider implements ILLMProvider {
    readonly name = 'ollama';
    private client: AxiosInstance;
    private modelName: string;
    private baseUrl: string;

    constructor(
        baseUrl: string = 'http://localhost:11434',
        modelName: string = 'llama3.2'
    ) {
        this.baseUrl = baseUrl;
        this.modelName = modelName;
        this.client = axios.create({
            baseURL: baseUrl,
            timeout: 120000, // 2 minutes for generation
        });

        logger.info(`Initialized Ollama provider with model: ${modelName} at ${baseUrl}`);
    }

    async isAvailable(): Promise<boolean> {
        try {
            const response = await this.client.get('/api/tags');
            const models = response.data.models || [];
            const hasModel = models.some((m: { name: string }) =>
                m.name.includes(this.modelName)
            );

            if (!hasModel) {
                logger.warn(`Model ${this.modelName} not found. Available: ${models.map((m: { name: string }) => m.name).join(', ')}`);
            }

            return true; // Server is reachable
        } catch (error) {
            logger.error('Ollama provider not available:', error);
            return false;
        }
    }

    async complete(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): Promise<LLMCompletionResult> {
        try {
            const ollamaMessages: OllamaChatMessage[] = messages.map((msg) => ({
                role: msg.role,
                content: msg.content,
            }));

            const response = await this.client.post<OllamaChatResponse>('/api/chat', {
                model: this.modelName,
                messages: ollamaMessages,
                stream: false,
                options: {
                    temperature: options?.temperature ?? 0.7,
                    num_predict: options?.maxTokens ?? 4096,
                    top_p: options?.topP ?? 0.9,
                    top_k: options?.topK ?? 40,
                    stop: options?.stopSequences,
                },
                format: options?.responseFormat === 'json' ? 'json' : undefined,
            });

            const data = response.data;

            logger.debug(`Ollama completion: ${data.eval_count || 0} tokens generated`);

            return {
                content: data.message.content,
                usage: {
                    promptTokens: data.prompt_eval_count || 0,
                    completionTokens: data.eval_count || 0,
                    totalTokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
                },
                model: data.model,
                finishReason: 'stop',
            };
        } catch (error) {
            logger.error('Ollama completion error:', error);
            throw error;
        }
    }

    async *completeStream(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): AsyncIterable<LLMStreamChunk> {
        try {
            const ollamaMessages: OllamaChatMessage[] = messages.map((msg) => ({
                role: msg.role,
                content: msg.content,
            }));

            const response = await this.client.post('/api/chat', {
                model: this.modelName,
                messages: ollamaMessages,
                stream: true,
                options: {
                    temperature: options?.temperature ?? 0.7,
                    num_predict: options?.maxTokens ?? 4096,
                    top_p: options?.topP ?? 0.9,
                    top_k: options?.topK ?? 40,
                },
            }, {
                responseType: 'stream',
            });

            for await (const chunk of response.data) {
                const lines = chunk.toString().split('\n').filter(Boolean);

                for (const line of lines) {
                    try {
                        const data = JSON.parse(line) as OllamaChatResponse;
                        yield {
                            content: data.message?.content || '',
                            isComplete: data.done,
                        };
                    } catch {
                        // Skip malformed JSON
                    }
                }
            }
        } catch (error) {
            logger.error('Ollama stream error:', error);
            throw error;
        }
    }

    async generateJSON<T>(
        messages: LLMMessage[],
        schema: object,
        options?: LLMCompletionOptions
    ): Promise<T> {
        // Add JSON formatting instructions
        const jsonMessages: LLMMessage[] = [
            {
                role: 'system',
                content: `You are a JSON generator. Respond ONLY with valid JSON. No markdown, no explanation, no code blocks.`,
            },
            ...messages,
            {
                role: 'user',
                content: `Generate JSON matching this schema:\n${JSON.stringify(schema, null, 2)}`,
            },
        ];

        const result = await this.complete(jsonMessages, {
            ...options,
            responseFormat: 'json',
            temperature: options?.temperature ?? 0.3, // Lower temp for structured output
        });

        // Clean up the response
        let jsonContent = result.content.trim();

        // Remove markdown code blocks if present
        if (jsonContent.startsWith('```json')) {
            jsonContent = jsonContent.slice(7);
        }
        if (jsonContent.startsWith('```')) {
            jsonContent = jsonContent.slice(3);
        }
        if (jsonContent.endsWith('```')) {
            jsonContent = jsonContent.slice(0, -3);
        }

        // Find JSON object/array in content
        const jsonStart = jsonContent.indexOf('{');
        const jsonArrayStart = jsonContent.indexOf('[');

        if (jsonStart === -1 && jsonArrayStart === -1) {
            throw new Error('No JSON found in response');
        }

        const startIndex = jsonStart === -1 ? jsonArrayStart :
            jsonArrayStart === -1 ? jsonStart :
                Math.min(jsonStart, jsonArrayStart);

        jsonContent = jsonContent.slice(startIndex);

        try {
            return JSON.parse(jsonContent) as T;
        } catch (error) {
            logger.error('Failed to parse JSON from Ollama:', jsonContent);
            throw new Error(`Invalid JSON response from Ollama: ${error}`);
        }
    }

    /**
     * Pull a model if not available
     */
    async pullModel(modelName?: string): Promise<void> {
        const model = modelName || this.modelName;
        logger.info(`Pulling model: ${model}`);

        await this.client.post('/api/pull', {
            name: model,
            stream: false,
        });

        logger.info(`Model ${model} pulled successfully`);
    }

    /**
     * List available models
     */
    async listModels(): Promise<string[]> {
        const response = await this.client.get('/api/tags');
        return (response.data.models || []).map((m: { name: string }) => m.name);
    }
}
