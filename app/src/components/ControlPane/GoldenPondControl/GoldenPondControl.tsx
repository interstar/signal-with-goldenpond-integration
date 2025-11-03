import styled from "@emotion/styled"
import { FC, useCallback, useEffect, useMemo } from "react"
import { observer } from "mobx-react-lite"
import { useHistory } from "../../../hooks/useHistory"
import { usePianoRoll } from "../../../hooks/usePianoRoll"
import { useGoldenPond } from "../../../hooks/useGoldenPond"
import { useSong } from "../../../hooks/useSong"
import { Button } from "../../ui/Button"
import { Select } from "../../ui/Select"
import { StyledNumberInput } from "../../ui/StyledNumberInput"
import { TextField } from "../../ui/TextField"
import {
  clearGoldenPondTracks,
  generateGoldenPondLines,
  harmonizeTrackWithGoldenPond,
} from "../../../integration/goldenpondIntegration"
import { LineControlRow } from "./LineControlRow"

export interface GoldenPondControlProps {
  width: number
  height: number
  axisWidth: number
}

const Container = styled.div`
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0.5rem 0.75rem;
  box-sizing: border-box;
  position: relative;
`

const Section = styled.div`
  margin-bottom: 0.75rem;
`

const SectionTitle = styled.h3`
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-text);
  margin: 0 0 0.4rem 0;
`

const Toolbar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-bottom: 0.5rem;
`

const ToolbarRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: nowrap;
  overflow-x: auto;
`

const GlobalControls = styled.div`
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  gap: 0.5rem;
  margin: 0;
  flex-wrap: nowrap;
`

const ControlGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 140px;
`

const ControlLabel = styled.label`
  font-size: 0.7rem;
  color: var(--color-text-secondary);
`

const ChordSequenceInput = styled(TextField)`
  width: 100%;
  height: 2rem;
  font-family: monospace;
  font-size: 0.875rem;
  padding: 0 0.5rem;
`

const LinesSection = styled.div`
  border: 1px solid var(--color-divider);
  border-radius: 0.25rem;
  padding: 0.25rem;
  background: var(--color-background);
`

const ButtonGroup = styled.div`
  display: flex;
  gap: 0.5rem;
  margin: 0;
`

// LineConfig type is imported from the store

// Note names for root selection
const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
]

// Mode names
const MODE_NAMES = ["Major", "Minor", "Harmonic Minor", "Melodic Minor"]

export const GoldenPondControl: FC<GoldenPondControlProps> = observer(({
  width,
  height,
  axisWidth,
}) => {
  const { getSong, timebase } = useSong()
  const { pushHistory } = useHistory()
  const { selectedTrackId } = usePianoRoll()
  const goldenPondStore = useGoldenPond()

  // Access observable properties so MobX tracks them
  // This ensures the component re-renders when these change
  const goldenDataJson = goldenPondStore.goldenDataJson
  const activeLines = goldenPondStore.activeLines

  // Get or create GoldenData instance from store
  // Re-create whenever goldenDataJson changes (MobX will track this)
  const goldenData = useMemo(() => {
    return goldenPondStore.getGoldenData(timebase)
  }, [goldenPondStore, timebase, goldenDataJson])

  // Extract current values from GoldenData for display
  const root = goldenData.root
  const mode = goldenData.mode
  const bpm = goldenData.bpm
  const chordDuration = goldenData.chordDuration
  const chordSequence = goldenData.chordSequence

  // Extract line configs from GoldenData + active state from store
  const displayLines = useMemo(() => {
    const result: Array<{ active: boolean, pattern: string, velocity: number, octave: number, gateLength: number }> = []
    
    // Build up to 4 lines
    for (let i = 0; i < 4; i++) {
      const line = goldenData.lines[i]
      const active = activeLines[i] ?? (i === 0) // Default: first line active
      
      if (line) {
        // Extract octave from transpose (transpose is in semitones, so divide by 12)
        const transpose = line.instrumentContext?.transpose ?? 0
        const octave = Math.round(transpose / 12)
        
        // Extract gateLength from instrumentContext
        const gateLength = line.instrumentContext?.gateLength ?? 0.8
        
        // Extract velocity from instrumentContext
        const velocity = line.instrumentContext?.velocity ?? 100
        
        result.push({
          active,
          pattern: line.pattern || "",
          velocity,
          octave,
          gateLength,
        })
      } else {
        // Empty line
        result.push({
          active,
          pattern: "",
          velocity: 100,
          octave: 0,
          gateLength: 0.8,
        })
      }
    }
    
    return result
  }, [goldenData.lines, activeLines])

  // Update GoldenData when UI values change
  const updateGlobalSetting = useCallback((field: string, value: any) => {
    goldenData[field] = value
    goldenData.setPPQ(timebase) // Ensure PPQ is always current
    goldenPondStore.setGoldenData(goldenData)
  }, [goldenData, timebase, goldenPondStore])

  const updateLine = useCallback((lineIndex: number, updates: Partial<{ pattern: string, active: boolean, velocity: number, octave: number, gateLength: number }>) => {
    // Handle active state separately (UI-only)
    if (updates.active !== undefined) {
      goldenPondStore.setActiveLine(lineIndex, updates.active)
    }

    // Ensure we have enough lines in GoldenData
    while (goldenData.lines.length <= lineIndex) {
      const context = new window.MidiInstrumentContext(lineIndex, 100, 0.8, 0)
      goldenData.addLine("", context)
    }

    const line = goldenData.lines[lineIndex]
    if (!line) return

    if (updates.pattern !== undefined) {
      line.pattern = updates.pattern
    }
    
    if (updates.velocity !== undefined || updates.octave !== undefined || updates.gateLength !== undefined) {
      // Update instrument context
      const currentContext = line.instrumentContext
      const newVelocity = updates.velocity !== undefined ? updates.velocity : (currentContext?.velocity ?? 100)
      const newTranspose = updates.octave !== undefined ? updates.octave * 12 : (currentContext?.transpose ?? 0)
      const newGateLength = updates.gateLength !== undefined ? updates.gateLength : (currentContext?.gateLength ?? 0.8)
      const context = new window.MidiInstrumentContext(
        lineIndex,
        newVelocity,
        newGateLength,
        newTranspose
      )
      line.instrumentContext = context
    }
    
    // Save GoldenData changes
    goldenPondStore.setGoldenData(goldenData)
  }, [goldenData, goldenPondStore])

  // Generate notes
  const handleGenerate = useCallback(() => {
    if (!window.GoldenData) {
      alert("GoldenPond library not loaded")
      return
    }

    try {
      pushHistory()

      // Ensure PPQ is current
      goldenData.setPPQ(timebase)
      
      // Create a copy for generation with only active lines
      const activeLines = displayLines.filter((lineConfig, idx) => {
        if (!lineConfig.active || !lineConfig.pattern.trim()) return false
        // Ensure the line exists in goldenData
        return idx < goldenData.lines.length
      })

      // Build a new GoldenData with only active lines
      // This can throw if chord sequence is invalid
      let generateData: any;
      try {
        generateData = new window.GoldenData()
        generateData.setPPQ(timebase)
        generateData.root = goldenData.root
        generateData.mode = goldenData.mode
        generateData.bpm = goldenData.bpm
        generateData.chordDuration = goldenData.chordDuration
        generateData.chordSequence = goldenData.chordSequence

        activeLines.forEach((lineConfig, lineIndex) => {
          if (lineIndex < goldenData.lines.length) {
            const originalLine = goldenData.lines[lineIndex]
            // This can throw if the pattern is invalid
            generateData.addLine(originalLine.pattern, originalLine.instrumentContext)
          }
        })
      } catch (error: any) {
        const errorMsg = error?.message || String(error) || "Unknown error"
        alert(`GoldenPond parsing error:\n\n${errorMsg}\n\nPlease check your chord sequence and rhythm patterns.`)
        console.error("Error creating GoldenData:", error)
        return
      }

      const song = getSong()
      
      // Clear tracks 1-4 first (if they exist) before regenerating
      try {
        clearGoldenPondTracks(song)
      } catch (error: any) {
        console.warn("Error clearing tracks (non-fatal):", error)
      }
      
      // Generate all lines (this will also create tracks if needed)
      // This now returns an array of error messages
      const errors = generateGoldenPondLines(generateData, song, timebase)

      if (errors.length > 0) {
        // Some lines failed, but we continue
        const errorMsg = errors.join("\n")
        alert(`GoldenPond generated notes with some errors:\n\n${errorMsg}\n\nCheck the console for details.`)
        console.warn("Generation completed with errors:", errors)
      } else {
        console.log(`✅ GoldenPond notes generated successfully`)
      }
    } catch (error: any) {
      // Catch any unexpected errors to prevent app crash
      const errorMsg = error?.message || String(error) || "Unknown error"
      alert(`Unexpected error during GoldenPond generation:\n\n${errorMsg}\n\nPlease check the console for details.`)
      console.error("Unexpected error generating GoldenPond notes:", error)
    }
  }, [goldenData, displayLines, getSong, timebase, pushHistory])

  // Clear tracks
  const handleClear = useCallback(() => {
    try {
      pushHistory()
      clearGoldenPondTracks(getSong())
      console.log("✅ GoldenPond tracks cleared")
    } catch (error: any) {
      console.error("Error clearing tracks:", error)
      alert(`Error: ${error.message}`)
    }
  }, [getSong, pushHistory])

  // Harmonize selected track
  const handleHarmonize = useCallback(() => {
    try {
      if (selectedTrackId == null || selectedTrackId === -1) {
        alert("Please select a track to harmonize")
        return
      }
      const song = getSong()
      const track = song.getTrack(selectedTrackId)
      if (!track || track.isConductorTrack) {
        alert("Cannot harmonize this track")
        return
      }
      pushHistory()
      // Ensure PPQ is current
      goldenData.setPPQ(timebase)
      const { corrected, total } = harmonizeTrackWithGoldenPond(
        track,
        song,
        goldenData,
        timebase,
        { mode: "scale", prefer: "closest", maxSemitoneMove: null }
      )
      console.log(`Harmonized ${corrected}/${total} notes on track ${selectedTrackId}`)
    } catch (e: any) {
      console.error("Error harmonizing track:", e)
      alert(`Error: ${e?.message || String(e)}`)
    }
  }, [selectedTrackId, getSong, pushHistory, goldenData, timebase])

  // Format root note for display
  const formatRootNote = (midiNote: number) => {
    const octave = Math.floor(midiNote / 12) - 1
    const noteName = NOTE_NAMES[midiNote % 12]
    return `${noteName}${octave}`
  }

  return (
    <Container>
      <Toolbar>
        <ToolbarRow>
          <ButtonGroup>
            <Button onClick={handleGenerate}>Generate</Button>
            <Button onClick={handleClear}>Clear</Button>
            <Button onClick={handleHarmonize}>Harmonize Selected Track</Button>
          </ButtonGroup>
        </ToolbarRow>
        <ToolbarRow>
          <GlobalControls>
            <ControlGroup>
              <ControlLabel>Root (MIDI)</ControlLabel>
              <StyledNumberInput
                value={root}
                onChange={(val) => updateGlobalSetting("root", val)}
                step={1}
              />
            </ControlGroup>

            <ControlGroup>
              <ControlLabel>Mode</ControlLabel>
              <Select value={mode} onChange={(e) => updateGlobalSetting("mode", parseInt(e.target.value))}>
                {MODE_NAMES.map((name, index) => (
                  <option key={index} value={index}>
                    {name}
                  </option>
                ))}
              </Select>
            </ControlGroup>

            <ControlGroup>
              <ControlLabel>BPM</ControlLabel>
              <StyledNumberInput
                value={bpm}
                onChange={(val) => updateGlobalSetting("bpm", val)}
                min={20}
                max={300}
                step={1}
              />
            </ControlGroup>

            <ControlGroup>
              <ControlLabel>Chord Duration (beats)</ControlLabel>
              <StyledNumberInput
                value={chordDuration}
                onChange={(val) => updateGlobalSetting("chordDuration", val)}
                min={1}
                max={64}
                step={1}
              />
            </ControlGroup>
          </GlobalControls>
        </ToolbarRow>
      </Toolbar>

      <Section>
        <ControlGroup>
          <ControlLabel>Chord Sequence</ControlLabel>
          <ChordSequenceInput
            type="text"
            value={chordSequence}
            onChange={(e) => updateGlobalSetting("chordSequence", e.target.value)}
            placeholder="e.g., 1,4,5,1"
          />
        </ControlGroup>
      </Section>

      <Section>
        <SectionTitle>Lines</SectionTitle>
        <LinesSection>
          {displayLines.map((lineConfig, lineIndex) => (
            <LineControlRow
              key={lineIndex}
              lineIndex={lineIndex}
              pattern={lineConfig.pattern}
              active={lineConfig.active}
              velocity={lineConfig.velocity}
              octave={lineConfig.octave}
              gateLength={lineConfig.gateLength}
              onPatternChange={(value) =>
                updateLine(lineIndex, { pattern: value })
              }
              onActiveChange={(value) =>
                updateLine(lineIndex, { active: value })
              }
              onVelocityChange={(value) =>
                updateLine(lineIndex, { velocity: value })
              }
              onOctaveChange={(value) =>
                updateLine(lineIndex, { octave: value })
              }
              onGateLengthChange={(value) =>
                updateLine(lineIndex, { gateLength: value })
              }
            />
          ))}
        </LinesSection>
      </Section>
    </Container>
  )
})

