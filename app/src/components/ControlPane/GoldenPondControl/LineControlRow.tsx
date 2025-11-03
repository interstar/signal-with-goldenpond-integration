import styled from "@emotion/styled"
import { FC } from "react"
import { Checkbox } from "../../ui/Checkbox"
import { Slider } from "../../ui/Slider"
import { TextField } from "../../ui/TextField"

const LineRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.5rem;
  border-bottom: 1px solid var(--color-divider);
  flex-wrap: wrap;
  
  &:last-child {
    border-bottom: none;
  }
`

const LineLabel = styled.div`
  font-size: 0.875rem;
  color: var(--color-text-secondary);
  min-width: 3rem;
`

const PatternInput = styled(TextField)`
  flex-grow: 1;
  min-width: 120px;
  max-width: 200px;
  height: 2rem;
  font-family: monospace;
  font-size: 0.875rem;
  padding: 0 0.5rem;
`

const SliderGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 140px;
`

const SliderLabel = styled.div`
  font-size: 0.75rem;
  color: var(--color-text-secondary);
  min-width: 3rem;
`

const SliderValue = styled.span`
  font-size: 0.75rem;
  font-family: monospace;
  min-width: 2rem;
  text-align: right;
`

const SliderContainer = styled.div`
  flex-grow: 1;
  min-width: 60px;
  max-width: 80px;
`

export interface LineControlRowProps {
  lineIndex: number
  pattern: string
  active: boolean
  velocity: number // 1 to 127
  octave: number // -2 to 2
  gateLength: number // 0.1 to 1.0
  onPatternChange: (value: string) => void
  onActiveChange: (value: boolean) => void
  onVelocityChange: (value: number) => void
  onOctaveChange: (value: number) => void
  onGateLengthChange: (value: number) => void
}

export const LineControlRow: FC<LineControlRowProps> = ({
  lineIndex,
  pattern,
  active,
  velocity,
  octave,
  gateLength,
  onPatternChange,
  onActiveChange,
  onVelocityChange,
  onOctaveChange,
  onGateLengthChange,
}) => {
  return (
    <LineRow>
      {/* Active checkbox */}
      <Checkbox
        checked={active}
        onCheckedChange={(checked) => {
          if (typeof checked === "boolean") {
            onActiveChange(checked)
          }
        }}
      />

      {/* Line label */}
      <LineLabel>Line {lineIndex}:</LineLabel>

      {/* Pattern input */}
      <PatternInput
        type="text"
        value={pattern}
        onChange={(e) => onPatternChange(e.target.value)}
        placeholder="e.g., 3/4 > 4"
      />

      {/* Velocity slider */}
      <SliderGroup>
        <SliderLabel>Vel:</SliderLabel>
        <SliderContainer>
          <Slider
            value={velocity}
            onChange={onVelocityChange}
            min={1}
            max={127}
            step={1}
          />
        </SliderContainer>
        <SliderValue>{velocity}</SliderValue>
      </SliderGroup>

      {/* Octave slider */}
      <SliderGroup>
        <SliderLabel>Octave:</SliderLabel>
        <SliderContainer>
          <Slider
            value={octave}
            onChange={onOctaveChange}
            min={-2}
            max={2}
            step={1}
          />
        </SliderContainer>
        <SliderValue>{octave}</SliderValue>
      </SliderGroup>

      {/* Gate length slider */}
      <SliderGroup>
        <SliderLabel>Gate:</SliderLabel>
        <SliderContainer>
          <Slider
            value={gateLength}
            onChange={onGateLengthChange}
            min={0.1}
            max={1.0}
            step={0.1}
          />
        </SliderContainer>
        <SliderValue>{gateLength.toFixed(1)}</SliderValue>
      </SliderGroup>
    </LineRow>
  )
}

