// Declare global GoldenPond types (since it's loaded via script tag)
declare global {
  interface Window {
    GoldenData: any;
    TimeManipulator: any;
    MidiInstrumentContext: any;
    LineGenerator: any;
  }
}

// Import Signal's track factory
import { emptyTrack } from "../track/TrackFactory"
import Track from "../track"

/**
 * Convert GoldenPond note to Signal NoteEvent format
 */
function convertGoldenPondNoteToSignal(note: any): {
  type: "channel";
  subtype: "note";
  tick: number;
  noteNumber: number;
  velocity: number;
  duration: number;
} {
  return {
    type: "channel",
    subtype: "note",
    tick: Math.round(note.getStartTime()), // Already in ticks (480 PPQ)
    noteNumber: note.getMidiNoteValue(),
    velocity: note.velocity || 100,
    duration: Math.max(1, Math.round(note.getLength())), // Min 1 tick
  };
}

/**
 * Ensure tracks 1-4 exist in the song (for GoldenPond mapping)
 * Creates blank tracks if they don't exist.
 * Returns the tracks array starting from index 1 (skipping conductor track)
 */
export function ensureGoldenPondTracks(song: any): Track[] {
  // Extend tracks array to at least index 4 (5 tracks total: 0=conductor, 1-4=GP tracks)
  while (song.tracks.length < 5) {
    const trackIndex = song.tracks.length;
    const channel = trackIndex - 1; // Channel = track index - 1 (skip conductor)
    
    // Create empty track with proper MIDI initialization
    const newTrack = emptyTrack(channel);
    song.addTrack(newTrack);
  }
  
  // Return tracks 1-4 (skip conductor at index 0)
  return [
    song.tracks[1],
    song.tracks[2],
    song.tracks[3],
    song.tracks[4]
  ];
}

/**
 * Generate notes for all active GoldenPond lines to their mapped tracks
 * GoldenPond lines 0-3 map to Signal tracks 1-4
 * Returns an array of error messages (empty if successful)
 */
export function generateAllLines(
  goldenData: any, // GoldenData instance
  song: any, // Signal Song
  songTimebase: number = 480
): string[] {
  const errors: string[] = [];
  
  try {
    // Ensure tracks 1-4 exist
    const gpTracks = ensureGoldenPondTracks(song);
    
    // Generate notes for each line
    const numLines = goldenData.lines.length;
    
    for (let lineIndex = 0; lineIndex < Math.min(numLines, 4); lineIndex++) {
      const track = gpTracks[lineIndex];
      if (!track) {
        console.warn(`Track ${lineIndex + 1} not available, skipping line ${lineIndex}`);
        continue;
      }
      
      // Skip conductor track (safety check)
      if (track.isConductorTrack) {
        console.warn(`Track ${lineIndex + 1} is conductor track, skipping`);
        continue;
      }
      
      try {
        // Generate notes for this line
        // This can throw if the pattern is invalid
        const lineGenerator = goldenData.makeLineGenerator(lineIndex);
        
        // Generate notes - this can also throw
        const goldenPondNotes = lineGenerator.generateNotes(0);
        
        // Convert to Signal format
        const signalEvents = goldenPondNotes.map((note: any) => {
          try {
            return convertGoldenPondNoteToSignal(note);
          } catch (e: any) {
            console.warn(`Error converting note on line ${lineIndex}:`, e);
            return null;
          }
        }).filter((e: any) => e !== null);
        
        // Debug: Log first few notes to check timing
        if (signalEvents.length > 0) {
          const firstFew = signalEvents.slice(0, Math.min(5, signalEvents.length)).map((e: any) => ({
            tick: e.tick,
            duration: e.duration,
            note: e.noteNumber,
            ticksPerQuarter: songTimebase,
            quarterNote: (e.tick / songTimebase).toFixed(3),
            sixteenthNote: (e.tick / (songTimebase / 4)).toFixed(3)
          }));
          console.log(`Line ${lineIndex} first notes:`, firstFew);
          console.log(`Line ${lineIndex} GoldenPond raw timings (first 3):`, goldenPondNotes.slice(0, 3).map((n: any) => ({
            startTime: n.getStartTime(),
            length: n.getLength(),
            roundedTick: Math.round(n.getStartTime())
          })));
        }
        
        // Add to track (Signal's addEvents auto-generates IDs)
        track.addEvents(signalEvents);
        
        console.log(`✅ Generated ${signalEvents.length} notes for line ${lineIndex} → track ${lineIndex + 1}`);
      } catch (error: any) {
        const errorMsg = `Line ${lineIndex + 1}: ${error?.message || String(error) || "Unknown error"}`;
        console.error(`Error generating line ${lineIndex}:`, error);
        errors.push(errorMsg);
      }
    }
  } catch (error: any) {
    // Catch any top-level errors (e.g., chord sequence parsing)
    const errorMsg = error?.message || String(error) || "Unknown error during generation";
    console.error("Error in generateAllLines:", error);
    errors.push(`Generation error: ${errorMsg}`);
  }
  
  return errors;
}

/**
 * Generate notes for all active GoldenPond lines to their mapped tracks
 * This is an alias for generateAllLines for clarity
 * Returns an array of error messages (empty if successful)
 */
export function generateGoldenPondLines(
  goldenData: any, // GoldenData instance
  song: any, // Signal Song
  songTimebase: number = 480
): string[] {
  return generateAllLines(goldenData, song, songTimebase);
}

/**
 * Harmonize a track's note events to fit the current GoldenPond progression.
 * - Uses chord index derived from event.tick and chordDuration
 * - Maps each note to nearest allowed tone (scale-based by default)
 */
export function harmonizeTrackWithGoldenPond(
  track: any,
  song: any,
  goldenData: any,
  songTimebase: number = 480,
  options: {
    mode?: "scale" | "chord"
    maxSemitoneMove?: number | null // null = unlimited
    prefer?: "closest" | "up" | "down"
  } = {}
): { corrected: number; total: number } {
  const { mode = "scale", maxSemitoneMove = null, prefer = "closest" } = options

  // Defensive checks
  if (!track || !song || !goldenData) {
    return { corrected: 0, total: 0 }
  }

  // Build progression from GoldenData
  const progression = goldenData.makeChordProgression
    ? goldenData.makeChordProgression()
    : new (window as any).ChordProgression(
        goldenData.root,
        goldenData.makeMode ? goldenData.makeMode() : (window as any).Mode.getMajorMode(),
        goldenData.chordSequence
      )

  const chordThings: any[] = progression.toChordThings()
  if (!chordThings || chordThings.length === 0) {
    return { corrected: 0, total: 0 }
  }

  const ticksPerChord = (goldenData.chordDuration || 4) * songTimebase

  // Helper: build scale from intervals
  const buildScaleFromIntervals = (tonic: number, intervals: number[]) => {
    const notes: number[] = [tonic]
    let current = tonic
    for (let i = 0; i < 6; i++) {
      current += intervals[i % intervals.length]
      notes.push(current)
    }
    return notes
  }

  // Helper: prefer secondary chord's temporary tonic when present
  const resolveSecondary = (ct: any): any => {
    try {
      if (ct && ct.secondary_degree != null && typeof ct.calculateAsSecondaryChord === "function") {
        return ct.calculateAsSecondaryChord()
      }
    } catch {}
    return ct
  }

  // Helper: get allowed tones for a chord (chord or scale context)
  const getAllowedTones = (rawCt: any): number[] => {
    const ct = resolveSecondary(rawCt)
    if (mode === "chord") {
      return ct.generateChordNotes()
    }
    // scale mode: build 7-note scale from the resolved chord's tonic and mode
    const tonic = ct.key
    const intervals = ct.mode?.intervals ?? []
    return buildScaleFromIntervals(tonic, intervals)
  }

  // Helper: map pitch to nearest allowed tone class with preference
  const mapToNearest = (pitch: number, allowed: number[]): number => {
    if (allowed.length === 0) return pitch
    const pc = ((pitch % 12) + 12) % 12
    let best: number | null = null
    let bestDist = Infinity

    const candidates: number[] = []
    for (const tone of allowed) {
      const tonePc = ((tone % 12) + 12) % 12
      // try same octave center ± k octaves
      for (let k = -2; k <= 2; k++) {
        candidates.push(tonePc + 12 * k + (pitch - pc))
      }
    }

    // Apply preference ordering
    const sortByPreference = (a: number, b: number) => {
      const da = Math.abs(a - pitch)
      const db = Math.abs(b - pitch)
      if (da !== db) return da - db
      if (prefer === "up") return (a - pitch) - (b - pitch)
      if (prefer === "down") return (b - pitch) - (a - pitch)
      return 0
    }

    candidates.sort(sortByPreference)

    for (const cand of candidates) {
      const d = Math.abs(cand - pitch)
      if (maxSemitoneMove != null && d > maxSemitoneMove) continue
      best = cand
      bestDist = d
      break
    }

    return best != null ? best : pitch
  }

  const updates: Array<{ id: number; noteNumber: number }> = []
  let corrected = 0
  let total = 0

  for (const ev of track.events) {
    if (ev.type !== "channel" || ev.subtype !== "note") continue
    total++
    const tick: number = ev.tick ?? 0
    const chordIndex = ticksPerChord > 0 ? Math.floor(tick / ticksPerChord) % chordThings.length : 0
    const ct = chordThings[chordIndex]
    const allowed = getAllowedTones(ct)
    const mapped = mapToNearest(ev.noteNumber, allowed)
    if (mapped !== ev.noteNumber) {
      corrected++
      updates.push({ id: ev.id, noteNumber: mapped })
    }
  }

  if (updates.length > 0) {
    track.updateEvents(updates)
  }

  return { corrected, total }
}

/**
 * Clear notes from tracks 1-4 (GoldenPond tracks)
 */
export function clearGoldenPondTracks(song: any): void {
  const gpTracks = ensureGoldenPondTracks(song);
  
  gpTracks.forEach((track, index) => {
    if (track && !track.isConductorTrack) {
      // Remove all note events
      const noteEventIds = track.events
        .filter((e: any) => e.type === "channel" && e.subtype === "note")
        .map((e: any) => e.id);
      
      if (noteEventIds.length > 0) {
        track.removeEvents(noteEventIds);
        console.log(`Cleared ${noteEventIds.length} notes from track ${index + 1}`);
      }
    }
  });
}

/**
 * Generate a simple arpeggio using GoldenPond and add notes to the selected track
 * (Legacy function - kept for the GP button)
 * Throws an error if generation fails
 */
export function generateArpeggio(
  track: any, // Signal Track
  songTimebase: number = 480
): void {
  // Check if GoldenPond is loaded
  if (!window.GoldenData) {
    throw new Error("GoldenPond library not loaded. Check goldenpond.js is available.");
  }

  try {
    // Create GoldenData instance
    const goldenData = new window.GoldenData();
    
    // Set up to match Signal's timebase
    goldenData.setPPQ(songTimebase); // Match Signal's 480 ticks/quarter
    
    // Simple settings for test
    goldenData.root = 60; // C4
    goldenData.mode = 1; // Major
    goldenData.chordSequence = "71,74,75,71"; // Simple progression
    goldenData.bpm = 120;
    goldenData.chordDuration = 8; // 8 beats per chord
    
    // Create instrument context
    const instrumentContext = new window.MidiInstrumentContext(
      0,      // channel
      100,    // velocity
      0.8,    // gate length
      0       // transpose (semitones)
    );
    
    // Add a simple arpeggio line: "3/4 > 4" means 3 notes in 4 steps, ascending
    // This can throw if the pattern is invalid
    goldenData.addLine("3/4 > 4", instrumentContext);
    
    // Generate notes - this can throw if parsing fails
    const lineGenerator = goldenData.makeLineGenerator(0);
    const goldenPondNotes = lineGenerator.generateNotes(0);
    
    // Convert to Signal format
    const signalEvents = goldenPondNotes.map((note: any) => {
      try {
        return convertGoldenPondNoteToSignal(note);
      } catch (e: any) {
        console.warn("Error converting note:", e);
        return null;
      }
    }).filter((e: any) => e !== null);
    
    // Add to track (Signal's addEvents auto-generates IDs)
    track.addEvents(signalEvents);
    
    console.log(`✅ Generated ${signalEvents.length} notes from GoldenPond`);
  } catch (error: any) {
    // Re-throw with more context
    const errorMsg = error?.message || String(error) || "Unknown error";
    throw new Error(`GoldenPond generation failed: ${errorMsg}`);
  }
}

