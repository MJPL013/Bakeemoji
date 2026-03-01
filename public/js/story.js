/**
 * Bakeemoji Story Module
 * Story generation (via existing API), Supabase save/load, audio player, display
 */
import { supabase } from './supabase-client.js';
import { getActiveChildProfileId } from './auth.js';
import { processStoryVocabulary } from './word-garden.js';

// ---- API call ----

export async function generateStory(emojis, theme, ageGroup, storyLanguage = 'english') {
    const response = await fetch('/api/stories/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emojis, theme, ageGroup, storyLanguage }),
    });
    const data = await response.json();
    if (!data.success) throw new Error(data.error || 'Failed to generate story');
    return data.story;
}

// ---- Supabase persistence ----

export async function saveStory(storyData, emojis, theme, ageGroup, category = 'classic', storyLanguage = 'english', heroStartEmotion = null) {
    const childId = getActiveChildProfileId();
    if (!childId) throw new Error('No active child profile');

    const row = {
        child_profile_id: childId,
        story_data: storyData,
        emojis,
        theme,
        age_group: ageGroup,
        story_category: category,
        story_language: storyLanguage,
    };
    if (heroStartEmotion) row.hero_start_emotion = heroStartEmotion;

    const { data, error } = await supabase
        .from('stories')
        .insert(row)
        .select()
        .single();
    if (error) throw error;

    // Process vocabulary into word garden
    if (storyData.vocabulary) {
        await processStoryVocabulary(childId, storyData.vocabulary);
    }

    return data;
}

export async function loadStory(storyId) {
    const { data, error } = await supabase
        .from('stories')
        .select('*')
        .eq('id', storyId)
        .single();
    if (error) throw error;
    return data;
}

export async function markStoryCompleted(storyId, reflection = null) {
    const updates = { completed: true };
    if (reflection) updates.reflection_response = reflection;
    const { error } = await supabase
        .from('stories')
        .update(updates)
        .eq('id', storyId);
    if (error) console.error('Error marking story complete:', error);
}

export async function saveEmotionReflection(storyId, heroEndEmotion, childConnection) {
    const updates = {};
    if (heroEndEmotion) updates.hero_end_emotion = heroEndEmotion;
    if (childConnection !== null && childConnection !== undefined) updates.child_emotion_connection = childConnection;
    const { error } = await supabase
        .from('stories')
        .update(updates)
        .eq('id', storyId);
    if (error) console.error('Error saving emotion reflection:', error);
}

// ---- Story Display ----

export function displayStory(story, timelineEl, selectedEmojis) {
    timelineEl.innerHTML = story.segments.map((segment, i) => {
        const words = segment.text.split(/(\s+)/);
        const wordSpans = words.map((word, wi) => {
            if (word.trim()) {
                const vocabMatch = story.vocabulary?.find(v =>
                    word.toLowerCase().includes(v.word.toLowerCase())
                );
                const vocabClass = vocabMatch ? 'vocab' : '';
                return `<span class="word ${vocabClass}" data-segment="${i}" data-word="${wi}" data-vocab="${vocabMatch?.word || ''}">${word}</span>`;
            }
            return word;
        }).join('');

        const segEmoji = selectedEmojis[i % selectedEmojis.length] || '📖';

        return `
      <div class="story-segment" data-segment="${i}">
        <div class="segment-marker">${i + 1}</div>
        <div class="segment-content">
          <div class="segment-text-box">
            <div class="segment-label">📖 Part ${i + 1}</div>
            <p class="segment-text">${wordSpans}</p>
          </div>
          <div class="segment-image-box" style="position:relative">
            <img class="segment-image"
              src="${segment.imageUrl || `https://via.placeholder.com/280x280/6B46C1/ffffff?text=Scene+${i + 1}`}"
              alt="Scene ${i + 1}"
              onerror="this.src='https://via.placeholder.com/280x280/6B46C1/ffffff?text=Scene+${i + 1}'"
            >
            <span class="segment-emoji-badge">${segEmoji}</span>
          </div>
        </div>
      </div>`;
    }).join('');

    // Activate first segment
    timelineEl.querySelector('.story-segment')?.classList.add('active');
}

// ---- Audio Player ----

export function setupAudioPlayer(story, elements) {
    const { audioPlayer, playBtn, scrubberFill, currentTimeEl, durationEl, scrubberEl } = elements;
    let isPlaying = false;
    let wordTimestamps = [];
    let rafId = null;

    if (story.audioTrack?.url) {
        audioPlayer.src = story.audioTrack.url;
        if (story.audioTrack.wordTimestamps) {
            // Normalize property names: backend uses startTime/endTime, frontend needs start/end
            wordTimestamps = story.audioTrack.wordTimestamps.map(ts => ({
                word: ts.word,
                start: ts.startTime ?? ts.start,
                end: ts.endTime ?? ts.end,
            }));
        }
    }

    function togglePlay() {
        if (isPlaying) {
            audioPlayer.pause();
            playBtn.textContent = '▶';
        } else {
            audioPlayer.play();
            playBtn.textContent = '⏸';
        }
        isPlaying = !isPlaying;
    }

    function formatTime(seconds) {
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    playBtn.addEventListener('click', togglePlay);

    // Scrubber progress via timeupdate (lightweight)
    audioPlayer.addEventListener('loadedmetadata', () => {
        durationEl.textContent = formatTime(audioPlayer.duration);
    });
    audioPlayer.addEventListener('timeupdate', () => {
        const pct = (audioPlayer.currentTime / audioPlayer.duration) * 100;
        scrubberFill.style.width = `${pct}%`;
        currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
    });

    // rAF-driven word highlighting — always in sync with actual audio position
    function highlightLoop() {
        highlightWordAtTime(audioPlayer.currentTime, wordTimestamps);
        rafId = requestAnimationFrame(highlightLoop);
    }

    audioPlayer.addEventListener('play', () => {
        if (rafId) cancelAnimationFrame(rafId);
        highlightLoop();
    });
    audioPlayer.addEventListener('pause', () => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    });
    audioPlayer.addEventListener('seeked', () => {
        highlightWordAtTime(audioPlayer.currentTime, wordTimestamps);
    });
    audioPlayer.addEventListener('ended', () => {
        isPlaying = false;
        playBtn.textContent = '▶';
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        document.querySelectorAll('.word.active').forEach(w => w.classList.remove('active'));
    });

    scrubberEl.addEventListener('click', (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const pct = (e.clientX - rect.left) / rect.width;
        audioPlayer.currentTime = pct * audioPlayer.duration;
    });

    return { togglePlay, getIsPlaying: () => isPlaying };
}

function highlightWordAtTime(currentTimeSec, wordTimestamps) {
    const wordEls = document.querySelectorAll('.word:not(:empty)');
    if (wordEls.length === 0) return;

    document.querySelectorAll('.word.active').forEach(w => w.classList.remove('active'));

    if (wordTimestamps.length > 0) {
        const currentTimeMs = currentTimeSec * 1000;
        // Binary search for the matching timestamp window
        let lo = 0, hi = wordTimestamps.length - 1, idx = -1;
        while (lo <= hi) {
            const mid = (lo + hi) >>> 1;
            if (wordTimestamps[mid].end < currentTimeMs) {
                lo = mid + 1;
            } else if (wordTimestamps[mid].start > currentTimeMs) {
                hi = mid - 1;
            } else {
                idx = mid;
                break;
            }
        }
        if (idx >= 0 && wordEls[idx]) {
            wordEls[idx].classList.add('active');
            scrollSegment(wordEls[idx]);
        }
    } else {
        // Fallback: estimate position proportionally
        const progress = Math.pow(currentTimeSec / (document.getElementById('audioPlayer')?.duration || 1), 0.75);
        const est = Math.floor(progress * wordEls.length);
        if (wordEls[est]) {
            wordEls[est].classList.add('active');
            scrollSegment(wordEls[est]);
        }
    }
}

function scrollSegment(wordEl) {
    const segment = wordEl.closest('.story-segment');
    if (segment && !segment.classList.contains('active')) {
        document.querySelectorAll('.story-segment').forEach(s => s.classList.remove('active'));
        segment.classList.add('active');
        segment.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

