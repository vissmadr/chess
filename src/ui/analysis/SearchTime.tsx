import { createSignal } from "solid-js";
import styles from "../GameView.module.css";

export const defaultSearchMs = 750;

export function SearchTime(props: {
  milliseconds: number;
  setMilliseconds: (value: number) => void;
}) {
  // Show the time while dragging, but start a new search only on commit.
  const [sliderTime, setSliderTime] = createSignal(props.milliseconds);
  const timeLabel = () => sliderTime() + " ms";

  return (
    <label class={styles.slider}>
      Time
      <strong>{timeLabel()}</strong>
      <input type="range" min="250" max="3000" step="50" value={sliderTime()}
        aria-label="Time" aria-valuetext={timeLabel()}
        onInput={event => setSliderTime(event.currentTarget.valueAsNumber)}
        onChange={event => props.setMilliseconds(event.currentTarget.valueAsNumber)} />
    </label>
  );
}
