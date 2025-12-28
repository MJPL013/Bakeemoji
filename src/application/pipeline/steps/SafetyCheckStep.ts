/**
 * Safety Check Step
 * Validates generated content for child safety
 */

import type { IPipelineStep, PipelineContext } from '../PipelineContext.js';
import { logger } from '../../../infrastructure/logging/logger.js';
import { getConfig } from '../../../infrastructure/config/ConfigurationManager.js';

// Blocked words and patterns (extend as needed)
const BLOCKED_PATTERNS = [
    // Violence
    /\b(kill|murder|death|die|blood|weapon|gun|knife|fight|attack|hurt|pain|suffer)\b/gi,
    // Inappropriate content
    /\b(hate|stupid|dumb|ugly|fat|scary|nightmare|monster|ghost|zombie|devil)\b/gi,
    // Adult themes
    /\b(alcohol|beer|wine|drunk|smoke|drug|cigarette)\b/gi,
    // Strong emotions (for very young children)
    /\b(terrified|horrified|panic|scream|cry|sob)\b/gi,
];

// Age-specific blocking thresholds
const AGE_THRESHOLDS = {
    '3-5': {
        maxMatchesAllowed: 0,
        additionalPatterns: [/\b(scary|dark|alone|lost|afraid)\b/gi],
    },
    '6-8': {
        maxMatchesAllowed: 1, // Allow mild conflict words
        additionalPatterns: [],
    },
    '9-12': {
        maxMatchesAllowed: 2, // Allow some dramatic language
        additionalPatterns: [],
    },
};

interface SafetyViolation {
    word: string;
    location: 'title' | 'segment' | 'vocabulary';
    segmentIndex?: number;
}

export class SafetyCheckStep implements IPipelineStep {
    readonly name = 'SafetyCheck';

    shouldSkip(context: PipelineContext): boolean {
        return getConfig().safety.level === 'relaxed';
    }

    async execute(context: PipelineContext): Promise<PipelineContext> {
        const startTime = Date.now();
        context.onProgress?.('Safety verification...', 88);

        const config = getConfig();
        const ageGroup = context.request.ageGroup;
        const threshold = AGE_THRESHOLDS[ageGroup];

        try {
            const violations: SafetyViolation[] = [];

            // Check title
            const titleViolations = this.checkText(context.story.metadata.title, 'title');
            violations.push(...titleViolations);

            // Check segments
            if (context.segments) {
                for (let i = 0; i < context.segments.length; i++) {
                    const segViolations = this.checkText(
                        context.segments[i].text,
                        'segment',
                        i,
                        threshold.additionalPatterns
                    );
                    violations.push(...segViolations);
                }
            }

            // Check vocabulary definitions
            if (context.vocabulary) {
                for (const vocab of context.vocabulary) {
                    const defViolations = this.checkText(vocab.definition, 'vocabulary');
                    violations.push(...defViolations);
                }
            }

            if (violations.length > threshold.maxMatchesAllowed) {
                logger.warn(`Safety violations found: ${violations.map((v) => v.word).join(', ')}`);

                if (config.safety.autoRegenerate) {
                    // Clean up the content
                    this.sanitizeContent(context, violations);

                    context.errors.push({
                        step: this.name,
                        message: `Sanitized ${violations.length} potentially inappropriate words`,
                        timestamp: new Date(),
                        recovered: true,
                    });
                } else {
                    throw new Error(`Content failed safety check: ${violations.length} violations`);
                }
            }

            logger.info(`Safety check passed (${violations.length} minor issues handled)`);

        } catch (error) {
            logger.error('Safety check failed:', error);
            context.errors.push({
                step: this.name,
                message: 'Safety check encountered an error',
                error: error instanceof Error ? error : new Error(String(error)),
                timestamp: new Date(),
                recovered: false,
            });
            throw error;
        }

        context.stepTimings[this.name] = Date.now() - startTime;
        context.onProgress?.('Safety verified!', 90);

        return context;
    }

    private checkText(
        text: string,
        location: 'title' | 'segment' | 'vocabulary',
        segmentIndex?: number,
        additionalPatterns: RegExp[] = []
    ): SafetyViolation[] {
        const violations: SafetyViolation[] = [];
        const patterns = [...BLOCKED_PATTERNS, ...additionalPatterns];

        for (const pattern of patterns) {
            const matches = text.match(pattern);
            if (matches) {
                for (const match of matches) {
                    violations.push({
                        word: match.toLowerCase(),
                        location,
                        segmentIndex,
                    });
                }
            }
        }

        return violations;
    }

    private sanitizeContent(context: PipelineContext, violations: SafetyViolation[]): void {
        // Create replacement map
        const replacements: Record<string, string> = {
            kill: 'stop',
            die: 'fall asleep',
            death: 'sleep',
            scary: 'surprising',
            monster: 'creature',
            ghost: 'spirit',
            fight: 'challenge',
            attack: 'approach',
            hate: 'dislike',
            stupid: 'silly',
            dumb: 'quiet',
            ugly: 'different',
            scream: 'call out',
            cry: 'feel sad',
            afraid: 'nervous',
            dark: 'dim',
            alone: 'by themselves',
            lost: 'exploring',
        };

        // Sanitize title
        context.story.metadata.title = this.replaceWords(
            context.story.metadata.title,
            replacements
        );

        // Sanitize segments
        if (context.segments) {
            context.segments = context.segments.map((seg) => ({
                ...seg,
                text: this.replaceWords(seg.text, replacements),
            }));
            context.story.segments = context.segments;
        }

        // Sanitize vocabulary
        if (context.vocabulary) {
            context.vocabulary = context.vocabulary.map((vocab) => ({
                ...vocab,
                definition: this.replaceWords(vocab.definition, replacements),
                context: this.replaceWords(vocab.context, replacements),
            }));
            context.story.vocabulary = context.vocabulary;
        }
    }

    private replaceWords(text: string, replacements: Record<string, string>): string {
        let result = text;
        for (const [word, replacement] of Object.entries(replacements)) {
            const regex = new RegExp(`\\b${word}\\b`, 'gi');
            result = result.replace(regex, replacement);
        }
        return result;
    }
}
