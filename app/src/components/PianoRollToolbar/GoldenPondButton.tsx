import styled from "@emotion/styled"
import { FC, useCallback } from "react"
import { Tooltip } from "../ui/Tooltip"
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
  const { getSong, timebase } = useSong()
  const { pushHistory } = useHistory()
  
  const handleClick = useCallback(() => {
    if (!selectedTrackId || selectedTrackId === -1) {
      alert("Please select a track first")
      return
    }
    
    const song = getSong()
    const track = song.getTrack(selectedTrackId)
    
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
  }, [selectedTrackId, timebase, pushHistory, getSong])
  
  return (
    <Tooltip title="Generate GoldenPond Arpeggio" side="top">
      <Button onMouseDown={handleClick}>
        GP
      </Button>
    </Tooltip>
  )
}

