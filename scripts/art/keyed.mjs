/** Strip chroma spill at antialiased rims before resampling the artwork. */
export function unspill(data, blue = false) {
  // Green scales on the Trufflosaurus use a blue screen instead.
  const key = blue ? 2 : 1;
  const other = 3 - key;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i],
      g = data[i + key],
      b = data[i + other];
    const green = g - Math.max(r, b);
    if (green < 20) continue;
    if (green >= 204) {
      data.fill(0, i, i + 4);
      continue;
    }
    const opacity = (229 - green) / 229;
    const clean = (g - 249 * (1 - opacity)) / opacity;
    data[i] = Math.min(255, Math.round(r / opacity));
    data[i + key] = Math.max(
      0,
      Math.min(Math.max(data[i], Math.round(b / opacity)), Math.round(clean)),
    );
    data[i + other] = Math.min(255, Math.round(b / opacity));
    data[i + 3] = Math.round(255 * opacity);
  }
}
