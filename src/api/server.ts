/**
 * Express API Server
 * Main entry point for the Bakeemoji API
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';

import { StoryGenerationPipeline } from '../application/pipeline/StoryGenerationPipeline.js';
import { MemoryCache } from '../infrastructure/cache/MemoryCache.js';
import { getConfig, validateConfig } from '../infrastructure/config/ConfigurationManager.js';
import { logger } from '../infrastructure/logging/logger.js';
import type { StoryRequest, Story, AgeGroup } from '../domain/entities/Story.js';

// Request validation schema
const GenerateStorySchema = z.object({
    emojis: z.array(z.string()).min(1).max(5),
    theme: z.string().optional(),
    ageGroup: z.enum(['3-5', '6-8', '9-12']).default('6-8'),
    userId: z.string().optional(),
    voicePreference: z.string().optional(),
    storyLanguage: z.enum(['english', 'hindi', 'hinglish']).default('english'),
});

export function createApp() {
    const app = express();
    const httpServer = createServer(app);

    // Socket.IO for real-time progress updates
    const io = new SocketIOServer(httpServer, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST'],
        },
    });

    // Middleware
    app.use(cors());
    app.use(express.json());
    app.use(express.static('public')); // Serve frontend
    app.use('/audio', express.static('storage/audio')); // Serve generated audio

    // Initialize services
    const cache = new MemoryCache();
    const pipeline = new StoryGenerationPipeline();

    // Track active generations
    const activeGenerations = new Map<string, string>(); // storyId -> socketId

    // Socket.IO connection handling
    io.on('connection', (socket) => {
        logger.debug(`Client connected: ${socket.id}`);

        socket.on('disconnect', () => {
            logger.debug(`Client disconnected: ${socket.id}`);
        });
    });

    // Health check endpoint
    app.get('/health', (_req: Request, res: Response) => {
        res.json({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            cache: {
                size: cache.size,
            },
        });
    });

    // Configuration endpoint (for debugging)
    app.get('/config', (_req: Request, res: Response) => {
        const config = getConfig();
        res.json({
            llm: {
                provider: config.llm.provider,
                model: config.llm.provider === 'gemini'
                    ? config.llm.gemini.model
                    : config.llm.ollama.model,
            },
            image: {
                provider: config.image.provider,
                style: config.image.style,
            },
            tts: {
                provider: config.tts.provider,
                voice: config.tts.voice,
            },
            safety: config.safety.level,
        });
    });

    // Generate story endpoint
    app.post('/api/stories/generate', async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Validate request
            const validation = GenerateStorySchema.safeParse(req.body);
            if (!validation.success) {
                res.status(400).json({
                    error: 'Invalid request',
                    details: validation.error.errors,
                });
                return;
            }

            const { emojis, theme, ageGroup, userId, voicePreference, storyLanguage } = validation.data;
            const socketId = req.headers['x-socket-id'] as string | undefined;

            // Create story request
            const storyRequest: StoryRequest = {
                userId: userId || 'anonymous',
                emojis,
                theme,
                ageGroup: ageGroup as AgeGroup,
                language: storyLanguage,
                voicePreference,
            };

            logger.info('Story generation requested', {
                emojis,
                theme,
                ageGroup,
                socketId,
            });

            // Progress callback for WebSocket updates
            const onProgress = (stage: string, progress: number) => {
                if (socketId) {
                    io.to(socketId).emit('progress', { stage, progress });
                }
            };

            // Join socket to room if provided
            if (socketId) {
                const socket = io.sockets.sockets.get(socketId);
                if (socket) {
                    socket.join('generation');
                }
            }

            // Execute pipeline with caching
            const result = await pipeline.executeWithCache(
                storyRequest,
                cache,
                onProgress
            );

            if (result.success && result.story) {
                res.json({
                    success: true,
                    storyId: result.story.metadata.storyId,
                    story: result.story,
                    metadata: {
                        cacheHit: result.cacheHit,
                        generationTime: result.totalDuration,
                        timings: result.timings,
                    },
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: result.error || 'Story generation failed',
                });
            }

        } catch (error) {
            next(error);
        }
    });

    // Get story by ID
    app.get('/api/stories/:storyId', async (req: Request, res: Response) => {
        const { storyId } = req.params;

        // For now, try cache only (add proper repository later)
        const story = await cache.get<Story>(`story:${storyId}`);

        if (story) {
            res.json({ success: true, story });
        } else {
            res.status(404).json({
                success: false,
                error: 'Story not found',
            });
        }
    });

    // Get story metadata only (for lazy loading)
    app.get('/api/stories/:storyId/metadata', async (req: Request, res: Response) => {
        const { storyId } = req.params;
        const story = await cache.get<Story>(`story:${storyId}`);

        if (story) {
            res.json({
                success: true,
                metadata: story.metadata,
            });
        } else {
            res.status(404).json({
                success: false,
                error: 'Story not found',
            });
        }
    });

    // Get story segments
    app.get('/api/stories/:storyId/segments', async (req: Request, res: Response) => {
        const { storyId } = req.params;
        const story = await cache.get<Story>(`story:${storyId}`);

        if (story) {
            res.json({
                success: true,
                segments: story.segments,
            });
        } else {
            res.status(404).json({
                success: false,
                error: 'Story not found',
            });
        }
    });

    // Get story vocabulary
    app.get('/api/stories/:storyId/vocabulary', async (req: Request, res: Response) => {
        const { storyId } = req.params;
        const story = await cache.get<Story>(`story:${storyId}`);

        if (story) {
            res.json({
                success: true,
                vocabulary: story.vocabulary,
            });
        } else {
            res.status(404).json({
                success: false,
                error: 'Story not found',
            });
        }
    });

    // Get story audio
    app.get('/api/stories/:storyId/audio', async (req: Request, res: Response) => {
        const { storyId } = req.params;
        const story = await cache.get<Story>(`story:${storyId}`);

        if (story) {
            res.json({
                success: true,
                audioTrack: story.audioTrack,
            });
        } else {
            res.status(404).json({
                success: false,
                error: 'Story not found',
            });
        }
    });

    // List available voices
    app.get('/api/voices', async (_req: Request, res: Response) => {
        // Return recommended child-friendly voices
        res.json({
            voices: [
                { id: 'en-US-AnaNeural', name: 'Ana (US)', language: 'en-US', gender: 'female', ageGroup: 'child' },
                { id: 'en-US-JennyNeural', name: 'Jenny (US)', language: 'en-US', gender: 'female', ageGroup: 'young' },
                { id: 'en-GB-MaisieNeural', name: 'Maisie (UK)', language: 'en-GB', gender: 'female', ageGroup: 'child' },
                { id: 'en-US-GuyNeural', name: 'Guy (US)', language: 'en-US', gender: 'male', ageGroup: 'adult' },
                { id: 'en-AU-NatashaNeural', name: 'Natasha (AU)', language: 'en-AU', gender: 'female', ageGroup: 'young' },
            ],
        });
    });

    // Error handler
    app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
        logger.error('Unhandled error:', err);
        res.status(500).json({
            success: false,
            error: 'Internal server error',
        });
    });

    return { app, httpServer, io };
}

// Start server
export async function startServer() {
    // Validate configuration
    const configErrors = validateConfig();
    if (configErrors.length > 0) {
        logger.error('Configuration errors:', configErrors);
        process.exit(1);
    }

    const config = getConfig();
    const { httpServer } = createApp();

    httpServer.listen(config.port, () => {
        logger.info(`🎨 Bakeemoji server running on http://localhost:${config.port}`);
        logger.info(`📊 Configuration:`, {
            llm: config.llm.provider,
            image: config.image.provider,
            tts: config.tts.provider,
            cache: config.cache.provider,
        });
    });
}
