import type { ActiveSingerId, PrimaryArtistId } from '../director/vocalCasting';
import type { EvaluatedLipSyncFrame } from './lipSyncEngine';

const artworkUrl = new URL('./sidaps-vocalists.webp', import.meta.url).href;

type Lead = 'male' | 'female';
type Rect = { x: number; y: number; width: number; height: number };
type Point = readonly [x: number, y: number, angle: number];

const faces = {
  male: { mouth: [560, 241, 0.18], eyes: [[538, 151, 0.12], [621, 178, 0.29]], crop: { x: 133, y: 0, width: 610, height: 850 }, anchor: 0.71 },
  female: { mouth: [1039, 335, -0.26], eyes: [[981, 273, -0.2], [1060, 249, -0.26]], crop: { x: 771, y: 86, width: 607, height: 850 }, anchor: 0.46 },
} satisfies Record<Lead, { mouth: Point; eyes: readonly Point[]; crop: Rect; anchor: number }>;

let image: HTMLImageElement | undefined;
let loading: Promise<HTMLImageElement> | undefined;

export function loadVocalistArtwork(): Promise<HTMLImageElement> {
  loading ??= new Promise((resolve, reject) => {
    const asset = new Image();
    asset.onload = () => {
      image = asset;
      resolve(asset);
    };
    asset.onerror = () => reject(new Error('Gambar vokalis SIDAPS tidak dapat dimuat.'));
    asset.src = artworkUrl;
  });
  return loading;
}

function blink(time: number, lead: Lead): number {
  const period = lead === 'male' ? 4.3 : 5.1;
  const phase = (time + (lead === 'male' ? 2.7 : 1.4)) % period;
  return Math.max(0, 1 - Math.abs(phase - 0.15) / 0.13);
}

function drawBlink(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, eye: Point, amount: number) {
  if (amount < 0.08) return;
  const [x, y, angle] = eye;
  const height = 1 + amount * 7;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, height, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = Math.min(0.98, amount * 1.55);
  ctx.drawImage(photo, x - 15, y - 14, 30, 7, -16, -height, 32, height * 2);
  ctx.strokeStyle = '#40302b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(0, 4, 12, 0);
  ctx.stroke();
  ctx.restore();
}

type MouthMotion = Pick<EvaluatedLipSyncFrame, 'openness' | 'roundness' | 'widthFactor'>;

function drawMouth(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, landmark: Point, motion: MouthMotion) {
  if (motion.openness < 0.025) return;
  const [x, y, angle] = landmark;
  const aperture = Math.min(1, Math.max(0, motion.openness));
  const width = 27 + Math.min(1, motion.widthFactor) * 6 - motion.roundness * 11;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 2, 35, 18, 0, 0, Math.PI * 2);
  ctx.clip();
  // Preserve the texture of the original lips while adding a small jaw opening.
  ctx.globalAlpha = Math.min(1, aperture * 2.8);
  ctx.rotate(-angle);
  ctx.drawImage(photo, x - 35, y - 18, 70, 36, -35, -18, 70, 36 + aperture * 7);
  ctx.rotate(angle);
  const shadow = ctx.createRadialGradient(0, 1, 1, 0, 1, width);
  shadow.addColorStop(0, '#35201f');
  shadow.addColorStop(0.8, '#44252a');
  shadow.addColorStop(1, '#522a2d00');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, 1 + aperture * 2, width, 1 + aperture * 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShot(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, area: Rect, crop: Rect, leads: Lead[], time: number, active: ActiveSingerId, mouth: MouthMotion | undefined, energy: number) {
  const side = leads[0];
  const voiceMotion = time === 0 ? 0 : energy;
  const zoom = 1.018 + 0.012 * (1 - Math.cos(time * 0.63)) + voiceMotion * 0.009;
  const scale = Math.max(area.width / crop.width, area.height / crop.height) * zoom;
  const frameWidth = area.width / scale;
  const frameHeight = area.height / scale;
  const minX = crop.x + 0.5;
  const maxX = crop.x + crop.width - frameWidth - 0.5;
  const minY = crop.y + 0.5;
  const maxY = crop.y + crop.height - frameHeight - 0.5;
  const aimX = crop.x + (leads.length === 2 ? crop.width / 2 : crop.width * faces[side].anchor);
  const aimY = crop.y + (leads.length === 2 ? frameHeight * 0.53 : Math.min(frameHeight * 0.55, 350));
  const x = Math.max(minX, Math.min(maxX, aimX - frameWidth / 2 + Math.sin(time * 0.83) * 5));
  const y = Math.max(minY, Math.min(maxY, aimY - frameHeight / 2 + Math.sin(time * 1.17) * 3 - voiceMotion * 3));
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();
  ctx.translate(area.x - x * scale, area.y - y * scale);
  ctx.scale(scale, scale);
  ctx.drawImage(photo, 0, 0);
  for (const lead of leads) {
    const face = faces[lead];
    for (const eye of face.eyes) drawBlink(ctx, photo, eye, blink(time, lead));
    if (mouth && (active === 'both' || active === lead)) drawMouth(ctx, photo, face.mouth, mouth);
  }
  ctx.restore();
}

export function renderVocalistStage(
  ctx: CanvasRenderingContext2D, width: number, height: number, time: number,
  cast: PrimaryArtistId, active: ActiveSingerId = 'none', mouth?: MouthMotion, energy = 0,
): void {
  const photo = image;
  ctx.fillStyle = '#101b21';
  ctx.fillRect(0, 0, width, height);
  if (!photo) {
    void loadVocalistArtwork().catch(() => {});
    return;
  }
  const vertical = height > width;
  if (cast === 'sidaps_duet' && vertical) {
    const split = Math.round(height / 2);
    drawShot(ctx, photo, { x: 0, y: 0, width, height: split }, faces.male.crop, ['male'], time, active, mouth, energy);
    drawShot(ctx, photo, { x: 0, y: split, width, height: height - split }, faces.female.crop, ['female'], time, active, mouth, energy);
    ctx.fillStyle = '#101b21';
    ctx.fillRect(0, split - 1, width, 2);
  } else if (cast === 'sidaps_duet') {
    drawShot(ctx, photo, { x: 0, y: 0, width, height }, { x: 0, y: 0, width: photo.naturalWidth, height: photo.naturalHeight }, ['male', 'female'], time, active, mouth, energy);
  } else {
    const lead = cast === 'sidaps_female' ? 'female' : 'male';
    drawShot(ctx, photo, { x: 0, y: 0, width, height }, faces[lead].crop, [lead], time, active, mouth, energy);
  }
  const shade = ctx.createLinearGradient(0, height * 0.56, 0, height);
  shade.addColorStop(0, '#101b2100');
  shade.addColorStop(1, '#101b2166');
  ctx.fillStyle = shade;
  ctx.fillRect(0, height * 0.56, width, height * 0.44);
}
