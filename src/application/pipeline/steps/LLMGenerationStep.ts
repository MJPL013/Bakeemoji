/**
 * LLM Generation Step
 * Generates story content from emoji input using configured LLM
 */

import type { IPipelineStep, PipelineContext } from '../PipelineContext.js';
import type { ILLMProvider, LLMMessage } from '../../../domain/interfaces/ILLMProvider.js';
import type { StorySegment, VocabularyWord, AgeGroup } from '../../../domain/entities/Story.js';
import { logger } from '../../../infrastructure/logging/logger.js';

// Schema for structured story output
interface StoryGenerationOutput {
    title: string;
    moral: string;
    segments: Array<{
        sequenceNumber: number;
        text: string;
        imagePrompt: string;
    }>;
    vocabulary: Array<{
        word: string;
        definition: string;
        context: string;
        difficulty: 'easy' | 'medium' | 'hard';
    }>;
}

// Age-appropriate settings
const AGE_SETTINGS: Record<AgeGroup, { wordLimit: number; vocabularyCount: number; sentenceComplexity: string }> = {
    '3-5': {
        wordLimit: 50,
        vocabularyCount: 3,
        sentenceComplexity: 'very simple, short sentences with 5-8 words each',
    },
    '6-8': {
        wordLimit: 80,
        vocabularyCount: 5,
        sentenceComplexity: 'simple sentences with occasional compound sentences',
    },
    '9-12': {
        wordLimit: 120,
        vocabularyCount: 7,
        sentenceComplexity: 'varied sentence structures with descriptive language',
    },
};

export class LLMGenerationStep implements IPipelineStep {
    readonly name = 'LLMGeneration';

    constructor(
        private llmProvider: ILLMProvider,
        private fallbackProvider?: ILLMProvider
    ) { }

    async execute(context: PipelineContext): Promise<PipelineContext> {
        const startTime = Date.now();
        context.onProgress?.('Crafting your story...', 20);

        try {
            const prompt = this.buildPrompt(context);
            const messages: LLMMessage[] = [
                { role: 'system', content: this.getSystemPrompt(context.request.ageGroup) },
                { role: 'user', content: prompt },
            ];

            logger.info(`Generating story with ${this.llmProvider.name} for emojis: ${context.request.emojis.join(' ')}`);

            let result: StoryGenerationOutput;

            try {
                result = await this.llmProvider.generateJSON<StoryGenerationOutput>(
                    messages,
                    this.getOutputSchema(),
                    { temperature: 0.8, maxTokens: 4096 }
                );
            } catch (error) {
                // Try fallback provider
                if (this.fallbackProvider) {
                    logger.warn(`Primary LLM failed, trying fallback: ${error}`);
                    result = await this.fallbackProvider.generateJSON<StoryGenerationOutput>(
                        messages,
                        this.getOutputSchema(),
                        { temperature: 0.8, maxTokens: 4096 }
                    );
                } else {
                    throw error;
                }
            }

            // Map to domain entities
            context.story.metadata.title = result.title;
            context.story.metadata.moral = result.moral;

            context.segments = result.segments.map((seg) => ({
                id: `seg_${context.storyId}_${seg.sequenceNumber}`,
                sequenceNumber: seg.sequenceNumber,
                text: seg.text,
                imagePrompt: seg.imagePrompt,
            }));

            context.imagePrompts = result.segments.map((seg) => seg.imagePrompt);

            context.vocabulary = result.vocabulary.map((vocab) => ({
                word: vocab.word,
                definition: vocab.definition,
                context: vocab.context,
                difficultyLevel: vocab.difficulty,
            }));

            context.story.segments = context.segments;
            context.story.vocabulary = context.vocabulary;

            logger.info(`Generated story: "${result.title}" with ${result.segments.length} segments`);

        } catch (error) {
            logger.error('LLM generation failed:', error);
            context.errors.push({
                step: this.name,
                message: 'Failed to generate story content',
                error: error instanceof Error ? error : new Error(String(error)),
                timestamp: new Date(),
                recovered: false,
            });
            throw error;
        }

        context.stepTimings[this.name] = Date.now() - startTime;
        context.onProgress?.('Story written!', 35);

        return context;
    }

    private buildPrompt(context: PipelineContext): string {
        const { emojis, theme, ageGroup } = context.request;
        const emojiNames = this.getEmojiNames(emojis);
        const settings = AGE_SETTINGS[ageGroup];

        return `
Create a children's story using these elements:

**Emojis/Characters**: ${emojis.join(' ')} (${emojiNames.join(', ')})
**Theme**: ${theme || 'adventure and friendship'}
**Target Age Group**: ${ageGroup} years old

**Requirements**:
1. Create exactly 4 story segments (beginning, rising action, climax, resolution)
2. Each segment should be ${settings.wordLimit} words maximum
3. Use ${settings.sentenceComplexity}
4. Include ${settings.vocabularyCount} vocabulary words appropriate for this age
5. Story must have a positive moral or lesson
6. All content must be safe, age-appropriate, and educational

**For each segment**, also provide an image prompt that would create a beautiful children's book illustration for that part of the story.

Generate the story now.
`.trim();
    }

    private getSystemPrompt(ageGroup: AgeGroup): string {
        return `You are a professional children's story writer who creates engaging, educational, and age-appropriate stories.

Your stories:
- Are always safe and appropriate for children aged ${ageGroup}
- Include positive messages about friendship, kindness, problem-solving, and learning
- Never include violence, scary content, or inappropriate themes
- Use creative, imaginative scenarios that spark curiosity
- Include opportunities for vocabulary learning

When creating image prompts:
- Describe scenes suitable for children's book illustrations
- Use warm, inviting colors and friendly character descriptions
- Never describe anything scary, violent, or inappropriate
- Include details about the setting, characters' expressions, and mood

You MUST respond with valid JSON only. No markdown, no explanations, just the JSON object.`;
    }

    private getOutputSchema(): object {
        return {
            type: 'object',
            properties: {
                title: { type: 'string', description: 'Story title, creative and engaging' },
                moral: { type: 'string', description: 'The lesson or moral of the story' },
                segments: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            sequenceNumber: { type: 'number', description: '1-4' },
                            text: { type: 'string', description: 'Story segment text' },
                            imagePrompt: { type: 'string', description: 'Children\'s book illustration prompt' },
                        },
                    },
                },
                vocabulary: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            word: { type: 'string' },
                            definition: { type: 'string', description: 'Child-friendly definition' },
                            context: { type: 'string', description: 'How the word is used in the story' },
                            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                        },
                    },
                },
            },
            required: ['title', 'moral', 'segments', 'vocabulary'],
        };
    }

    private getEmojiNames(emojis: string[]): string[] {
        // Simple emoji to name mapping (extend as needed)
        const emojiMap: Record<string, string> = {
            '🦁': 'lion',
            '🐶': 'dog',
            '🐱': 'cat',
            '🐰': 'rabbit',
            '🦊': 'fox',
            '🐻': 'bear',
            '🐼': 'panda',
            '🐨': 'koala',
            '🐸': 'frog',
            '🦋': 'butterfly',
            '🌈': 'rainbow',
            '🌟': 'star',
            '🎈': 'balloon',
            '🏰': 'castle',
            '🌲': 'forest',
            '🌊': 'ocean',
            '🚀': 'rocket',
            '🎪': 'circus',
            '🎨': 'art',
            '📚': 'book',
            '🎵': 'music',
            '🍎': 'apple',
            '🍕': 'pizza',
            '🎂': 'cake',
            '👸': 'princess',
            '🤴': 'prince',
            '🧙': 'wizard',
            '🧚': 'fairy',
            '🦄': 'unicorn',
            '🐉': 'dragon',
        };

        return emojis.map((emoji) => emojiMap[emoji] || 'character');
    }
}
