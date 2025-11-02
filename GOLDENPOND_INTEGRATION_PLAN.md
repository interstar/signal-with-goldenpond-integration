# GoldenPond Integration Plan - Minimum Viable Test

## Overview

This is a step-by-step plan to integrate GoldenPond into Signal with a minimal test:
- Copy GoldenPond library
- Create integration code
- Add a button to generate arpeggio notes
- Test that notes appear in the piano roll

---

## Step 1: Copy GoldenPond Library

### 1.1 Locate Source File
- **Source**: `current/haxe/for-distribution/web-app/goldenpond.js`
- **Destination**: `current/haxe/for-distribution/signal/app/public/goldenpond.js`

### 1.2 Copy File
```bash
cd current/haxe/for-distribution
cp web-app/goldenpond.js signal/app/public/goldenpond.js
```

### 1.3 Verify
- File exists in `signal/app/public/goldenpond.js`
- File will be copied to `dist/` during build automatically

---

## Step 2: Load GoldenPond in HTML

### 2.1 Edit HTML Template
**File**: `signal/app/public/edit.html`

### 2.2 Add Script Tag
Add before the closing `</head>` tag:
```html
<!-- Load GoldenPond library -->
<script src="./goldenpond.js"></script>
```

### 2.3 Result
After build, `goldenpond.js` will be available globally via `window.GoldenData`, `window.TimeManipulator`, etc.

**Note**: Since Signal uses webpack, we could also use CopyWebpackPlugin, but script tag is simpler for this test.

---

## Step 3: Create Integration Code

### 3.1 Create Integration File
**File**: `signal/app/src/integration/goldenpondIntegration.ts`

### 3.2 File Structure
```typescript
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
  goldenData.mode = 0; // Major
  goldenData.chordSequence = "1,4,5,1"; // Simple progression
  goldenData.bpm = 120;
  goldenData.chordDuration = 4; // 4 beats per chord
  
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
```

### 3.3 TypeScript Types (Optional)
We can create a proper types file later, but for now using `any` is fine for the test.

---

## Step 4: Create Button Component

### 4.1 Create Button Component
**File**: `signal/app/src/components/PianoRollToolbar/GoldenPondButton.tsx`

### 4.2 Component Code
```typescript
import styled from "@emotion/styled"
import { FC, useCallback } from "react"
import { Tooltip } from "../ui/Tooltip"
import { useTrack } from "../../hooks/useTrack"
import { usePianoRoll } from "../../hooks/usePianoRoll"
import { useSong } from "../../hooks/useSong"
import { useHistory } from "../../hooks/useHistory"
import { generateArpeggio } from "../../integration/goldenpondIntegration"

const Button = styled.button`
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 0.25rem 0.5rem;
  color: var(--color-text);
  cursor: pointer;
  font-size: 0.75rem;
  
  &:hover {
    background: var(--color-highlight);
  }
  
  &:active {
    opacity: 0.8;
  }
`

export const GoldenPondButton: FC = () => {
  const { selectedTrackId } = usePianoRoll()
  const { getTrack, timebase } = useSong()
  const { pushHistory } = useHistory()
  
  const handleClick = useCallback(() => {
    if (!selectedTrackId || selectedTrackId === -1) {
      alert("Please select a track first")
      return
    }
    
    const track = getTrack(selectedTrackId)
    
    if (!track) {
      alert("Track not found")
      return
    }
    
    try {
      // Save state for undo
      pushHistory()
      
      // Generate and add notes
      generateArpeggio(track, timebase)
    } catch (error: any) {
      console.error("Error generating GoldenPond notes:", error)
      alert(`Error: ${error.message}`)
    }
  }, [selectedTrackId, timebase, pushHistory, getTrack])
  
  return (
    <Tooltip title="Generate GoldenPond Arpeggio" side="top">
      <Button onMouseDown={handleClick}>
        GP
      </Button>
    </Tooltip>
  )
}
```

**Note**: We'll need to fix the hook usage - `getTrack` should come from `useSong()`, not be called inside the callback. Let me revise:

```typescript
import styled from "@emotion/styled"
import { FC, useCallback } from "react"
import { Tooltip } from "../ui/Tooltip"
import { useTrack } from "../../hooks/useTrack"
import { usePianoRoll } from "../../hooks/usePianoRoll"
import { useSong } from "../../hooks/useSong"
import { useHistory } from "../../hooks/useHistory"
import { generateArpeggio } from "../../integration/goldenpondIntegration"

const Button = styled.button`
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 0.25rem 0.5rem;
  color: var(--color-text);
  cursor: pointer;
  font-size: 0.75rem;
  
  &:hover {
    background: var(--color-highlight);
  }
  
  &:active {
    opacity: 0.8;
  }
`

export const GoldenPondButton: FC = () => {
  const { selectedTrackId } = usePianoRoll()
  const { getTrack, timebase } = useSong()
  const { pushHistory } = useHistory()
  
  const handleClick = useCallback(async () => {
    if (!selectedTrackId || selectedTrackId === -1) {
      alert("Please select a track first")
      return
    }
    
    const track = getTrack(selectedTrackId)
    
    if (!track) {
      alert("Track not found")
      return
    }
    
    try {
      // Save state for undo
      pushHistory()
      
      // Generate and add notes
      await generateArpeggio(track, timebase)
    } catch (error: any) {
      console.error("Error generating GoldenPond notes:", error)
      alert(`Error: ${error.message}`)
    }
  }, [selectedTrackId, timebase, pushHistory, getTrack])
  
  return (
    <Tooltip title="Generate GoldenPond Arpeggio" side="top">
      <Button onMouseDown={handleClick}>
        GP
      </Button>
    </Tooltip>
  )
}
```

---

## Step 5: Add Button to Toolbar

### 5.1 Edit PianoRollToolbar
**File**: `signal/app/src/components/PianoRollToolbar/PianoRollToolbar.tsx`

### 5.2 Import Button
Add import at top:
```typescript
import { GoldenPondButton } from "./GoldenPondButton"
```

### 5.3 Add to Toolbar
Add the button after `PianoRollToolSelector` (where Pencil/Selection tools are):
```typescript
export const PianoRollToolbar: FC = () => {
  return (
    <Toolbar>
      <TrackListMenuButton />
      <TrackNameInput />
      <EventListButton />
      <Spacer />
      <InstrumentButton />
      <InstrumentBrowser />
      <VolumeSlider />
      <PanSlider />
      <FlexibleSpacer />
      <PianoRollToolSelector />
      <GoldenPondButton />  {/* <-- ADD THIS */}
      <QuantizeSelector />
      <AutoScrollButton />
    </Toolbar>
  )
}
```

---

## Step 6: Testing Checklist

### 6.1 Build & Run
```bash
cd signal
npm start
```

### 6.2 Test Steps
1. ✅ Open `http://localhost:3000/edit`
2. ✅ Open browser console (F12) - check for errors
3. ✅ Verify "GP" button appears in toolbar (next to Pencil/Selection tools)
4. ✅ Select a track (click on track name in track list)
5. ✅ Click "GP" button
6. ✅ Check console for "✅ Generated X notes from GoldenPond"
7. ✅ Verify notes appear in piano roll
8. ✅ Verify notes play when you click Play

### 6.3 Expected Behavior
- Button appears in toolbar
- Clicking button adds arpeggio notes to selected track
- Notes are visible in piano roll
- Notes play when playback is started
- Can undo with Ctrl+Z (history support)

### 6.4 Troubleshooting

**"GoldenPond library not loaded" error:**
- Check `goldenpond.js` is in `app/public/`
- Check script tag is in `edit.html`
- Check browser console for 404 errors

**"Track not found" error:**
- Make sure a track is selected
- First track is conductor track - select second track

**Notes don't appear:**
- Check console for errors
- Verify `addEvents` is being called
- Check note tick values are valid (non-negative)

**TypeScript errors:**
- May need to add type definitions
- Can use `// @ts-ignore` temporarily for testing

---

## Step 7: File Structure Summary

After implementation, you should have:

```
signal/
├── app/
│   ├── public/
│   │   ├── edit.html          (modified - added script tag)
│   │   └── goldenpond.js      (copied)
│   └── src/
│       ├── components/
│       │   └── PianoRollToolbar/
│       │       ├── PianoRollToolbar.tsx  (modified)
│       │       └── GoldenPondButton.tsx  (new)
│       └── integration/
│           └── goldenpondIntegration.ts  (new)
```

---

## Step 8: Next Steps (After Test Works)

Once the minimal test works:

1. **Improve Button UI**
   - Better icon/styling
   - Loading state during generation
   - Success/error feedback

2. **Add Configuration**
   - Dialog to configure GoldenPond settings
   - Root, mode, chord sequence inputs
   - Pattern selector

3. **Multiple Lines**
   - Generate multiple tracks at once
   - One track per GoldenPond line

4. **TypeScript Types**
   - Create proper type definitions for GoldenPond
   - Better type safety

---

## Implementation Order

1. ✅ Copy `goldenpond.js` to `app/public/`
2. ✅ Add script tag to `edit.html`
3. ✅ Create `goldenpondIntegration.ts`
4. ✅ Create `GoldenPondButton.tsx`
5. ✅ Add button to `PianoRollToolbar.tsx`
6. ✅ Test and debug
7. ✅ Iterate based on results

---

## Notes

- **Script Loading**: We're loading GoldenPond via `<script>` tag because it's a global library. Could also use dynamic import or webpack externals, but script tag is simplest for this test.

- **Type Safety**: We're using `any` types for GoldenPond objects initially. Can add proper types later.

- **Error Handling**: Basic error handling with alerts. Can improve with better UI feedback.

- **Undo Support**: Using `pushHistory()` so users can undo the generated notes.

- **Track Selection**: Button checks that a track is selected before generating.

---

## Ready to Implement!

This plan provides a clear path from copying files to having a working button. Each step builds on the previous one, making it easy to test incrementally.

Let me know if you'd like me to start implementing any of these steps!

