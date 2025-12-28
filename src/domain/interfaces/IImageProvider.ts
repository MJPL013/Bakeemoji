/**
 * Interface for Image Generation Providers
 * Implementations: GeminiImagenProvider, OllamaVisionProvider
 */

export interface ImageGenerationOptions {
    width?: number;
    height?: number;
    style?: ImageStyle;
    safetyLevel?: 'strict' | 'moderate' | 'none';
    numberOfImages?: number;
}

export type ImageStyle =
    | 'children_book'
    | 'cartoon'
    | 'watercolor'
    | 'digital_art'
    | 'pencil_sketch'
    | 'vibrant_illustration';

export interface GeneratedImage {
    url: string;
    base64?: string;
    width: number;
    height: number;
    prompt: string;
    revisedPrompt?: string;
    format: 'png' | 'jpeg' | 'webp';
}

export interface IImageProvider {
    /**
     * Provider name for logging and analytics
     */
    readonly name: string;

    /**
     * Check if the provider is available
     */
    isAvailable(): Promise<boolean>;

    /**
     * Generate an image from a text prompt
     */
    generateImage(
        prompt: string,
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage>;

    /**
     * Generate multiple images for story segments
     */
    generateBatch(
        prompts: string[],
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage[]>;

    /**
     * Edit/enhance an existing image
     */
    editImage?(
        imageUrl: string,
        prompt: string,
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage>;
}
