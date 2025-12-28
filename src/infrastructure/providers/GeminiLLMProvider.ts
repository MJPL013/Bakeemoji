/**
 * Gemini LLM Provider Implementation
 * Uses Google's Generative AI SDK for text generation
 */

import { GoogleGenerativeAI, GenerativeModel, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import type {
    ILLMProvider,
    LLMMessage,
    LLMCompletionOptions,
    LLMCompletionResult,
    LLMStreamChunk
} from '../../domain/interfaces/ILLMProvider.js';
import { logger } from '../logging/logger.js';

export class GeminiLLMProvider implements ILLMProvider {
    readonly name = 'gemini';
    private client: GoogleGenerativeAI;
    private model: GenerativeModel;
    private modelName: string;

    constructor(apiKey: string, modelName: string = 'gemini-2.0-flash-exp') {
        this.client = new GoogleGenerativeAI(apiKey);
        this.modelName = modelName;
        this.model = this.client.getGenerativeModel({
            model: modelName,
            safetySettings: [
                {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                },
            ],
        });

        logger.info(`Initialized Gemini provider with model: ${modelName}`);
    }

    async isAvailable(): Promise<boolean> {
        try {
            // Simple test to check if API is reachable
            const result = await this.model.generateContent('Hello');
            return result.response !== undefined;
        } catch (error) {
            logger.error('Gemini provider not available:', error);
            return false;
        }
    }

    async complete(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): Promise<LLMCompletionResult> {
        try {
            const prompt = this.convertMessagesToPrompt(messages);

            const generationConfig = {
                temperature: options?.temperature ?? 0.7,
                maxOutputTokens: options?.maxTokens ?? 4096,
                topP: options?.topP ?? 0.9,
                topK: options?.topK ?? 40,
                stopSequences: options?.stopSequences,
            };

            const result = await this.model.generateContent({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig,
            });

            const response = result.response;
            const text = response.text();

            // Estimate tokens (Gemini doesn't always return exact counts)
            const promptTokens = Math.ceil(prompt.length / 4);
            const completionTokens = Math.ceil(text.length / 4);

            logger.debug(`Gemini completion: ${completionTokens} tokens generated`);

            return {
                content: text,
                usage: {
                    promptTokens,
                    completionTokens,
                    totalTokens: promptTokens + completionTokens,
                },
                model: this.modelName,
                finishReason: 'stop',
            };
        } catch (error) {
            logger.error('Gemini completion error:', error);
            throw error;
        }
    }

    async *completeStream(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): AsyncIterable<LLMStreamChunk> {
        try {
            const prompt = this.convertMessagesToPrompt(messages);

            const generationConfig = {
                temperature: options?.temperature ?? 0.7,
                maxOutputTokens: options?.maxTokens ?? 4096,
                topP: options?.topP ?? 0.9,
                topK: options?.topK ?? 40,
            };

            const result = await this.model.generateContentStream({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig,
            });

            for await (const chunk of result.stream) {
                const text = chunk.text();
                yield {
                    content: text,
                    isComplete: false,
                };
            }

            yield {
                content: '',
                isComplete: true,
            };
        } catch (error) {
            logger.error('Gemini stream error:', error);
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
            ...messages,
            {
                role: 'user',
                content: `Respond ONLY with valid JSON matching this schema. No markdown, no explanation, just JSON:\n${JSON.stringify(schema, null, 2)}`,
            },
        ];

        const result = await this.complete(jsonMessages, {
            ...options,
            temperature: options?.temperature ?? 0.5, // Lower temp for structured output
        });

        // Clean up the response - remove markdown code blocks if present
        let jsonContent = result.content.trim();
        if (jsonContent.startsWith('```json')) {
            jsonContent = jsonContent.slice(7);
        }
        if (jsonContent.startsWith('```')) {
            jsonContent = jsonContent.slice(3);
        }
        if (jsonContent.endsWith('```')) {
            jsonContent = jsonContent.slice(0, -3);
        }

        try {
            return JSON.parse(jsonContent.trim()) as T;
        } catch (error) {
            logger.error('Failed to parse JSON from Gemini:', jsonContent);
            throw new Error(`Invalid JSON response from Gemini: ${error}`);
        }
    }

    private convertMessagesToPrompt(messages: LLMMessage[]): string {
        return messages
            .map((msg) => {
                if (msg.role === 'system') {
                    return `System Instructions:\n${msg.content}\n`;
                }
                if (msg.role === 'assistant') {
                    return `Assistant: ${msg.content}`;
                }
                return `User: ${msg.content}`;
            })
            .join('\n\n');
    }
}
