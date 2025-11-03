import { action, makeObservable, observable } from "mobx"
import { makePersistable } from "mobx-persist-store"

/**
 * GoldenPondStore - Persists GoldenData state
 * Uses GoldenData as the source of truth, but stores it as JSON for persistence
 */
export class GoldenPondStore {
  // Store GoldenData as JSON string for persistence
  goldenDataJson: string = ""
  // Track which lines are active (UI-only, not stored in GoldenData)
  activeLines: boolean[] = [true, false, false, false]

  constructor() {
    makeObservable(this, {
      goldenDataJson: observable,
      activeLines: observable,
      setGoldenData: action,
      setActiveLine: action,
      reset: action,
    })

    // Initialize with default if empty
    if (!this.goldenDataJson || this.goldenDataJson === "") {
      this.reset()
    }

    makePersistable(this, {
      name: "GoldenPondStore",
      properties: ["goldenDataJson", "activeLines"],
      storage: window.localStorage,
    })
  }

  /**
   * Get a GoldenData instance from the stored JSON
   */
  getGoldenData(ppq: number = 480): any {
    if (!this.goldenDataJson || this.goldenDataJson === "") {
      return this.createDefaultGoldenData(ppq)
    }

    try {
      const data = JSON.parse(this.goldenDataJson)
      const goldenData = new window.GoldenData()
      
      // Restore all properties
      goldenData.root = data.root
      goldenData.mode = data.mode
      goldenData.chordSequence = data.chordSequence
      goldenData.stutter = data.stutter ?? 0
      goldenData.bpm = data.bpm
      goldenData.chordDuration = data.chordDuration
      goldenData.setPPQ(ppq) // Use current song's PPQ (ignore stored PPQ)
      
      // Clear existing lines and restore them
      goldenData.lines = []
      if (data.lines && Array.isArray(data.lines)) {
        for (const lineData of data.lines) {
          // Parse instrumentContextData (it's stored as a JSON string)
          let instrumentData: any = {}
          try {
            if (typeof lineData.instrumentContextData === 'string') {
              instrumentData = JSON.parse(lineData.instrumentContextData)
            } else {
              instrumentData = lineData.instrumentContextData || {}
            }
          } catch (e) {
            console.warn("Error parsing instrumentContextData:", e)
          }
          
          // Recreate instrument context from stored data
          const instrumentContext = new window.MidiInstrumentContext(
            instrumentData.chan ?? 0,
            instrumentData.velocity ?? 100,
            instrumentData.gateLength ?? 0.8,
            instrumentData.transpose ?? 0
          )
          goldenData.addLine(lineData.pattern || "", instrumentContext)
        }
      }
      
      return goldenData
    } catch (error) {
      console.error("Error restoring GoldenData:", error)
      return this.createDefaultGoldenData(ppq)
    }
  }

  /**
   * Save a GoldenData instance to the store
   */
  setGoldenData = (goldenData: any) => {
    if (!goldenData || !goldenData.toJSON) {
      console.error("Invalid GoldenData instance")
      return
    }
    this.goldenDataJson = goldenData.toJSON()
  }

  /**
   * Set active state for a line (UI-only, not part of GoldenData)
   */
  setActiveLine = (lineIndex: number, active: boolean) => {
    if (lineIndex >= 0 && lineIndex < 4) {
      this.activeLines[lineIndex] = active
    }
  }

  /**
   * Create a default GoldenData instance
   */
  private createDefaultGoldenData(ppq: number): any {
    const goldenData = new window.GoldenData()
    goldenData.root = 60 // C4
    goldenData.mode = 0 // Major
    goldenData.bpm = 120
    goldenData.chordDuration = 4
    goldenData.chordSequence = "1,4,5,1"
    goldenData.setPPQ(ppq)
    
    // Add default lines
    const line1Context = new window.MidiInstrumentContext(0, 100, 0.8, 0)
    goldenData.addLine("3/4 > 4", line1Context)
    
    const line2Context = new window.MidiInstrumentContext(1, 100, 0.8, 0)
    goldenData.addLine("1/2 1 4", line2Context)
    
    return goldenData
  }

  /**
   * Reset to default GoldenData
   */
  reset = () => {
    const defaultData = this.createDefaultGoldenData(480)
    this.goldenDataJson = defaultData.toJSON()
    this.activeLines = [true, false, false, false]
  }
}

