/** A vec4 uniform for definePass, starting at `x, y, z, w`. */
export function uniformVec4(
  x = 0,
  y = 0,
  z = 0,
  w = 0,
): {
  value: Float32Array;
  type: 'vec4<f32>';
} {
  return { value: new Float32Array([x, y, z, w]), type: 'vec4<f32>' };
}
