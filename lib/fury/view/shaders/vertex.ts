/** The standard Pixi filter vertex stage, shared by every brawl shader. */
export const FILTER_VERTEX = `
  in vec2 aPosition;
  out vec2 vTextureCoord;
  uniform vec4 uInputSize;
  uniform vec4 uOutputFrame;
  uniform vec4 uOutputTexture;
  void main() {
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    gl_Position = vec4(position, 0.0, 1.0);
    vTextureCoord = aPosition * uOutputFrame.zw * uInputSize.zw;
  }
`;

/**
 * The same stage for full-screen effects. `vUnit` runs 0..1 across the
 * filtered area, and `vScale` converts a distance in those units to texels.
 */
export const SCREEN_VERTEX = `
  in vec2 aPosition;
  out vec2 vTextureCoord;
  out vec2 vUnit;
  out vec2 vScale;
  uniform vec4 uInputSize;
  uniform vec4 uOutputFrame;
  uniform vec4 uOutputTexture;
  void main() {
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    gl_Position = vec4(position, 0.0, 1.0);
    vScale = uOutputFrame.zw * uInputSize.zw;
    vTextureCoord = aPosition * vScale;
    vUnit = aPosition;
  }
`;
