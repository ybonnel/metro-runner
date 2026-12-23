export const segmentLength = 28;
export const zoneLength = segmentLength * 14;
const blendDistance = segmentLength;

export const zones = [
  { name: 'Triage Est', fog: 0x918281, density: .0086, skyTint: 0xffffff, night: 0, clouds: .68,
    sun: [-.203, .157, -.97], sunlight: 0xffc28d, sunlightPower: 2.68, skyLight: 0xc0d4f4, groundLight: 0x766553,
    ambient: 1.25, reflections: .77, lamp: 0xffb563, lampPower: 125, panorama: 1 },
  { name: 'Tunnel Central', fog: 0x283941, density: .019, skyTint: 0x53616b, night: .92, clouds: .25,
    sun: [-.31, .41, -.86], sunlight: 0x8bc8dd, sunlightPower: .23, skyLight: 0xaad6dd, groundLight: 0x51626d,
    ambient: .82, reflections: .33, lamp: 0xb9eeff, lampPower: 178, panorama: 1 },
  { name: 'Viaduc du Fleuve', fog: 0x758caa, density: .0095, skyTint: 0x99bdef, night: .38, clouds: .44,
    sun: [.41, .105, -.90], sunlight: 0x9dbfef, sunlightPower: 2, skyLight: 0xaacaf2, groundLight: 0x6c7993,
    ambient: 1.4, reflections: .67, lamp: 0x96c2fc, lampPower: 65, panorama: 2.25 },
  { name: 'Gare Nocturne', fog: 0x312d4f, density: .014, skyTint: 0x405ca0, night: .88, clouds: .35,
    sun: [.29, .52, -.79], sunlight: 0x7a80b9, sunlightPower: .63, skyLight: 0x859fce, groundLight: 0x652b57,
    ambient: .91, reflections: .45, lamp: 0x57e9ff, lampPower: 152, panorama: 1.23 },
];

export function zoneIndex(distance) {
  return Math.floor(Math.max(0, distance) / zoneLength) % zones.length;
}

export function zoneBlend(distance) {
  const index = zoneIndex(distance);
  if (distance < zoneLength - blendDistance) return { from: 0, to: 0, mix: 0 };
  const position = distance % zoneLength;
  if (position < blendDistance) {
    const t = .5 + position / (2 * blendDistance);
    return { from: (index + zones.length - 1) % zones.length, to: index, mix: t * t * (3 - 2 * t) };
  }
  if (position > zoneLength - blendDistance) {
    const t = (position - zoneLength + blendDistance) / (2 * blendDistance);
    return { from: index, to: (index + 1) % zones.length, mix: t * t * (3 - 2 * t) };
  }
  return { from: index, to: index, mix: 0 };
}
