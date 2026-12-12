import { createLiquidData } from "./liquid-field.js";

self.onmessage = ({ data:{ id, width, height, depth, peakDepth } }) => {
  try {
    const data = createLiquidData(width, height, depth, true, peakDepth);
    const { offsets, taps, coefficients } = data.flow;
    self.postMessage({ id, data }, [data.depth.buffer, data.baseline.buffer, data.rimTint.buffer,
      offsets.buffer, taps.buffer, coefficients.buffer]);
  } catch {
    self.postMessage({ id });
  }
};
