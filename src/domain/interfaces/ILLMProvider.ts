/**
 * Interface for LLM Providers
 * Implementations: GeminiProvider, OllamaProvider (Llama3.2, Qwen3)
 */

export interface LLMMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface LLMCompletionOptions {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
    topK?: number;
    stopSequences?: string[];
    responseFormat?: 'text' | 'json';
}

export interface LLMCompletionResult {
    content: string;
    usage: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
    model: string;
    finishReason: 'stop' | 'length' | 'content_filter' | 'error';
}

export interface LLMStreamChunk {
    content: string;
    isComplete: boolean;
}

export interface ILLMProvider {
    /**
     * Provider name for logging and analytics
     */
    readonly name: string;

    /**
     * Check if the provider is available
     */
    isAvailable(): Promise<boolean>;

    /**
     * Generate a completion from messages
     */
    complete(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): Promise<LLMCompletionResult>;

    /**
     * Generate a streaming completion
     */
    completeStream(
        messages: LLMMessage[],
        options?: LLMCompletionOptions
    ): AsyncIterable<LLMStreamChunk>;

    /**
     * Generate structured JSON output
     */
    generateJSON<T>(
        messages: LLMMessage[],
        schema: object,
        options?: LLMCompletionOptions
    ): Promise<T>;
}
