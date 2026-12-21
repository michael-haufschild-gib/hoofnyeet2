import { ArenaQuad, centredEffect } from './quad';

// One small quad, in radii of the shadow. The far side of the disk folds
// over the top. Its second, fainter image curls under the near side.
const DISK = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform vec3 uWell;
float ribbon(float distance, float width) {
  float u=distance / width;
  return 1.0 / (1.0 + u*u);
}
float layers(float radius, float orbital, float speed, float grain) {
  // Faster on the inside. Whole turns at each harmonic keep the seam shut.
  float phase=orbital * 3.0 + speed / max(0.25,0.14 + radius);
  float swirl=sin(phase + 9.0*radius);
  float fire=sin(phase*3.0 + 31.0*radius + swirl*0.69);
  float stripe=sin(radius*82.0 + phase + 0.67*fire);
  return 0.81+0.12*swirl + 0.17*fire + 0.21*stripe*grain;
}

vec3 ember(float heat) {
  vec3 gas= mix(vec3(0.23,0.026,0.017),vec3(0.99,0.23,0.031),smoothstep(0.0,0.50,heat));
  gas=mix(gas,vec3(1.0,0.71,0.18),smoothstep(0.45,0.93,heat));
  return mix(gas,vec3(1.0,0.998,0.85),smoothstep(0.84,1.39,heat));
}

void main() {
  vec2 p=(vUV-0.5)*vec2(6.72,3.94);
  float d=length(p);
  float ax=abs(p.x);
  float aa=clamp(uWell.z,0.008,0.095);
  float grain=1.0-smoothstep(0.018,0.059,aa);
  float speed=uWell.x;
  float pull=uWell.y;
  float angle=atan(p.y,p.x+0.00001);
  float edge=1.0-smoothstep(2.52,3.32,ax);
  float body=1.0-smoothstep(0.96-aa,0.96+aa,d);
  float side=clamp(0.78-p.x*0.24,0.4,1.25);
  // A razor line on the shadow. The light falls to absolute black inside it.
  float rim=ribbon(d-0.985,0.016+aa*0.61);
  float glare=ribbon(d-1.012,0.105);
  float inner=1.0-smoothstep(0.86,1.0,d);

  // Project the front edge as an ellipse. The hole hides the distant edge.
  float slant=0.152-0.049*pull;
  vec2 disk=vec2(p.x,p.y/slant);
  float radius=length(disk);
  float visible=smoothstep(-0.10,0.074,p.y)+(1.0-smoothstep(-0.10,0.074,p.y))*smoothstep(0.97,1.32,d);
  float start=1.18-0.28*pull;
  float lane=smoothstep(start-0.19,start+0.11,radius)*(1.0-smoothstep(1.69,3.24,radius))*visible;
  float gas=layers(radius,atan(disk.y,disk.x+0.00001),speed,grain);
  float streak=lane*(1.5-0.25*radius)*(0.48+0.76*gas);
  float axis=0.37 * ribbon(p.y,slant*0.65)*smoothstep(0.94,1.52,ax);
  float haze=ribbon(p.y-0.09,0.31)*smoothstep(0.72,1.34,ax);
  // The image of the luminous back edge wraps around the apparent shadow.
  float top=1.0-smoothstep(-0.12,0.35,p.y);
  float orbit=1.094+0.04*top+0.015*sin(2.0*angle);
  float lensed=d-orbit;
  float reach=0.072+0.082*top;
  float curl=ribbon(lensed,reach);
  float bands=layers(1.0+lensed*2.64,angle,-speed*0.71,grain);
  float far=(0.41+0.59*top)*bands*curl*smoothstep(0.984,1.045,d);
  float lobe=smoothstep(0.035,0.39,-p.y)*ribbon(lensed-0.195,0.071);
  float nearEdge=ribbon(radius-start-0.17,0.094)*lane;
  float heat=(streak+0.54*nearEdge+axis+far*1.18+lobe*0.31)*side;
  heat=max(heat,1.57*rim+0.36*glare);
  float energy=clamp(lane*1.77+glare+1.86*curl+0.56*lobe+0.49*haze,0.0,1.0);
  float air=edge*(1.0-smoothstep(1.55,1.96,abs(p.y)));
  float alpha=max(body,energy*air);
  vec3 hot=ember(heat);
  vec3 dark=vec3(0.012,0.006,0.021);
  float exposure=max(lane,1.0-inner);
  vec3 colour=mix(dark,hot,clamp(exposure+rim,0.0,1.0));
  finalColor=vec4(colour*alpha,alpha)*vColor;
}
`;

/** A tilted accretion disk around a black shadow. No scene sample or full-canvas pass. */
export class Singularity extends ArenaQuad {
  private readonly clock = new Float32Array(3);
  readonly view = centredEffect('accretion', DISK, {
    gravity: { uWell: { value: this.clock, type: 'vec3<f32>' } },
  });

  /** Differential rotation accelerates as the disk falls in. @hot */
  spin(age: number, radius: number, pull: number, zoom: number) {
    this.clock[0] = age * 8.5 + pull * 2.1;
    this.clock[1] = pull;
    this.clock[2] = 1 / Math.max(1, radius * zoom);
    this.view.scale.set(radius * 6.72, radius * 3.94);
  }
}
