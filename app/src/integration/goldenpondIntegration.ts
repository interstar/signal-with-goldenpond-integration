// Declare global GoldenPond types (since it's loaded via script tag)
declare global {
  interface Window {
    GoldenData: any;
    TimeManipulator: any;
    MidiInstrumentContext: any;
    LineGenerator: any;
  }
}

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
 * Generate a simple arpeggio using GoldenPond and add notes to the selected track
 */
export function generateArpeggio(
  track: any, // Signal Track
  songTimebase: number = 480
): void {
  // Check if GoldenPond is loaded
  if (!window.GoldenData) {
    throw new Error("GoldenPond library not loaded. Check goldenpond.js is available.");
  }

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
  goldenData.addLine("3/4 > 4", instrumentContext);
  
  // Generate notes
  const lineGenerator = goldenData.makeLineGenerator(0);
  const goldenPondNotes = lineGenerator.generateNotes(0);
  
  // Convert to Signal format
  const signalEvents = goldenPondNotes.map(convertGoldenPondNoteToSignal);
  
  // Add to track (Signal's addEvents auto-generates IDs)
  track.addEvents(signalEvents);
  
  console.log(`✅ Generated ${signalEvents.length} notes from GoldenPond`);
}

