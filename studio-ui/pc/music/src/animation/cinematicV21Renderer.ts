import { drawLyricCaption } from './lyricCaptions';
import { renderVocalistStage } from './vocalistStage';
import { drawNeighborhoodPedestrians } from './neighborhood';
/**
 * SIDAPS MUSIC VIDEO STUDIO V2.1 — Cinematic 2D Environment, Camera & Glitch-Safe Frame Renderer
 *
 * Implements:
 * - 9 cohesive 2D cinematic environments with explicit ground plane (`groundY`) & proportional architecture
 * - Separate Cinematic Camera System (`establishing`, `wide`, `full_body`, `medium_full`, `medium`,
 *   `medium_close_up`, `close_up`, `extreme_close_up` + smooth pan/dolly/tracking)
 * - 100% Full-Body Grounding Guarantee: full-body/wide/establishing shots ALWAYS show complete legs,
 *   knees, ankles, shoes, and contact shadow firmly planted on the floor/street!
 * - Video Glitch Prevention Guard: balanced `ctx.save()`/`ctx.restore()`, finite coordinate checks,
 *   dev-only skeleton overlay strictly suppressed during export, and shared preview-export output.
 */

import {
  renderFemaleSidapsActivity,
  renderSidapsActivity,
  type ActivityId,
} from './activityRenderer';
import { renderMultiCharacterScene } from './multiCharacterRenderer';
import { getActiveSingerAtTime } from '../director/vocalCasting';
import {
  drawCinematicPostGrade,
  drawRain,
  drawWetStreet,
  drawCitySkyline,
  drawSkyBackdrop,
  NAVY_NIGHT_SKY,
} from './environments';
import {
  computeBeatBodyMotion,
  evaluateGuitarPerformanceAtTime,
} from './acousticGuitarRig';
import {
  buildVisemeTimelineFromLyrics,
  evaluateLipSyncAtTime,
  type VisemeEvent,
} from './lipSyncEngine';
import {
  DEFAULT_BRANDING_CONFIG,
  drawSidapsWatermark,
  type BrandingConfig,
} from './brandingRenderer';
import { drawCinematicOpening } from './cinematicOpening';
import {
  clamp,
  getActiveLyricState,
  smoothstep,} from '../data/songTimeline';
import {
  getActiveSceneForProject,
  type StudioProject,
} from '../data/studioProject';
import type {
  CameraMovementType,
  CameraShotType,
  EnvironmentId,
  LightingPreset,
  StoryboardSceneV21,
} from '../director/creativeDirector';
import type { SupportShotKind } from '../director/vocalPerformanceDirector';
import type { CharacterEmotion, WardrobeStyle } from './characterRig';
import type { AudioFrameMetrics } from './sceneRenderer';

const v21VisemeCache = new WeakMap<object, VisemeEvent[]>();

function getCachedVisemesV21(project: StudioProject): VisemeEvent[] {
  const existing = v21VisemeCache.get(project.lyrics);
  if (existing) return existing;
  const built = buildVisemeTimelineFromLyrics(project.lyrics);
  v21VisemeCache.set(project.lyrics, built);
  return built;
}

/**
 * Renders one of the 9 coherent 2D environments and returns the exact ground plane Y
 * where the artist's shoes & furniture legs must sit.
 */
export function drawCinematicEnvironment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  envId: EnvironmentId,
  lighting: LightingPreset,
  time: number,
  beatPulse = 0,
  extraHints?: { lateNightClockHint?: boolean; walkingScene?: boolean },
): { groundY: number; rimSide: -1 | 0 | 1; rimIntensity: number; warmth: number } {
  const s = Math.min(w / 1280, h / 720);
  const groundY = h * 0.86;

  switch (envId) {
    case 'city_rain_street': {
      const horizonY = h * 0.62;
      drawSkyBackdrop(ctx, w, h, NAVY_NIGHT_SKY, time, false);
      drawCitySkyline(ctx, w, h, horizonY, time * 18, time, beatPulse, 1.15);
      drawWetStreet(ctx, w, h, horizonY, time, [w * 0.22, w * 0.52, w * 0.82], beatPulse, false);
      if (extraHints?.walkingScene) drawNeighborhoodPedestrians(ctx, w, h, time, horizonY);
      // Warm glowing streetlamps
      for (const lx of [w * 0.18, w * 0.82]) {
        ctx.strokeStyle = '#1B2438';
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(lx, horizonY + 46 * s);
        ctx.lineTo(lx, horizonY - 190 * s);
        ctx.stroke();
        const g = ctx.createRadialGradient(lx, horizonY - 190 * s, 4 * s, lx, horizonY - 160 * s, 120 * s);
        g.addColorStop(0, 'rgba(246, 206, 138, 0.72)');
        g.addColorStop(0.5, 'rgba(220, 166, 94, 0.18)');
        g.addColorStop(1, 'rgba(220, 166, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, horizonY - 160 * s, 120 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      drawRain(ctx, w, h, time, 0.55, 0.4);
      return { groundY: h * 0.87, rimSide: 1, rimIntensity: 0.72, warmth: 0.34 };
    }

    case 'open_road_horizon':
    case 'sunrise_overlook': {
      const isSunrise = envId === 'sunrise_overlook' || lighting === 'morning_soft';
      const horizonY = h * 0.6;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      if (isSunrise) {
        sky.addColorStop(0, '#14233C');
        sky.addColorStop(0.45, '#485B7B');
        sky.addColorStop(0.78, '#CA8F6C');
        sky.addColorStop(1, '#F2D3AE');
      } else {
        sky.addColorStop(0, '#0C1528');
        sky.addColorStop(0.52, '#2B354D');
        sky.addColorStop(0.84, '#905D46');
        sky.addColorStop(1, '#C98A63');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 4);

      // Sun / horizon glow
      const sunX = w * 0.54;
      const sunY = horizonY - (isSunrise ? 18 * s : 6 * s);
      const sun = ctx.createRadialGradient(sunX, sunY, 8 * s, sunX, sunY, w * 0.42);
      sun.addColorStop(0, isSunrise ? 'rgba(255, 244, 224, 0.9)' : 'rgba(244, 186, 134, 0.65)');
      sun.addColorStop(0.45, 'rgba(220, 152, 102, 0.24)');
      sun.addColorStop(1, 'rgba(220, 152, 102, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);

      // Distant mountain ridge
      ctx.fillStyle = isSunrise ? '#25334C' : '#151E30';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= w; x += 64) {
        ctx.lineTo(x, horizonY - 20 * s - Math.sin(x * 0.005 + 1.1) * 28 * s);
      }
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // Ground plane / overlook deck / road
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      groundGrad.addColorStop(0, isSunrise ? '#242C3D' : '#141B29');
      groundGrad.addColorStop(1, '#0B0F19');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      if (envId === 'sunrise_overlook') {
        // Minimal clean overlook railing behind character
        ctx.strokeStyle = '#2B364C';
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 52 * s);
        ctx.lineTo(w, horizonY + 52 * s);
        ctx.stroke();
        for (let px = w * 0.1; px < w; px += w * 0.18) {
          ctx.beginPath();
          ctx.moveTo(px, horizonY + 52 * s);
          ctx.lineTo(px, horizonY + 115 * s);
          ctx.stroke();
        }
      } else {
        // Perspective road
        ctx.fillStyle = '#1B2232';
        ctx.beginPath();
        ctx.moveTo(w * 0.44, horizonY);
        ctx.lineTo(w * 0.56, horizonY);
        ctx.lineTo(w * 0.88, h);
        ctx.lineTo(w * 0.12, h);
        ctx.closePath();
        ctx.fill();
      }
      return { groundY: h * 0.87, rimSide: 0, rimIntensity: 0.78, warmth: isSunrise ? 0.65 : 0.52 };
    }

    case 'office_desk': {
      // Clean modern evening office interior with glass skyline window & hardwood floor
      const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      wallGrad.addColorStop(0, '#101624');
      wallGrad.addColorStop(1, '#1A2334');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, h * 0.72);

      // Large panoramic office window showing quiet night skyline
      const wx = w * 0.1;
      const wy = h * 0.08;
      const ww = w * 0.8;
      const wh = h * 0.5;
      ctx.fillStyle = '#0A1222';
      ctx.fillRect(wx, wy, ww, wh);
      drawCitySkyline(ctx, w, h, wy + wh, 80, time, beatPulse * 0.3, 0.85);
      ctx.strokeStyle = '#253147';
      ctx.lineWidth = 6 * s;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.33, wy);
      ctx.lineTo(wx + ww * 0.33, wy + wh);
      ctx.moveTo(wx + ww * 0.66, wy);
      ctx.lineTo(wx + ww * 0.66, wy + wh);
      ctx.stroke();

      // Floor plane clearly separated from wall (ground plane at h * 0.87)
      const floorGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
      floorGrad.addColorStop(0, '#171C28');
      floorGrad.addColorStop(1, '#0C1018');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = '#263042';
      ctx.fillRect(0, h * 0.72, w, 3 * s);
      return { groundY: h * 0.87, rimSide: -1, rimIntensity: 0.45, warmth: 0.25 };
    }

    case 'cafe_evening': {
      const wall = ctx.createLinearGradient(0, 0, 0, h * 0.74);
      wall.addColorStop(0, '#171318');
      wall.addColorStop(1, '#261D1C');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h * 0.74);

      // Cozy cafe arched window with evening bokeh
      const wx = w * 0.12;
      const wy = h * 0.1;
      const ww = w * 0.44;
      const wh = h * 0.48;
      ctx.fillStyle = '#0F182A';
      ctx.fillRect(wx, wy, ww, wh);
      for (let i = 0; i < 8; i++) {
        const bx = wx + ((i * 73 + 22) % 90) * 0.01 * ww;
        const by = wy + ((i * 41 + 35) % 60) * 0.01 * wh;
        ctx.fillStyle = 'rgba(244, 198, 128, 0.24)';
        ctx.beginPath();
        ctx.arc(bx, by, (10 + (i % 3) * 6) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#3B281E';
      ctx.lineWidth = 6 * s;
      ctx.strokeRect(wx, wy, ww, wh);

      // Warm hanging Edison lamps
      for (const px of [w * 0.28, w * 0.74]) {
        ctx.strokeStyle = '#1B1516';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h * 0.16);
        ctx.stroke();
        const glow = ctx.createRadialGradient(px, h * 0.18, 4 * s, px, h * 0.18, 170 * s);
        glow.addColorStop(0, 'rgba(255, 218, 152, 0.56)');
        glow.addColorStop(0.5, 'rgba(226, 162, 92, 0.16)');
        glow.addColorStop(1, 'rgba(226, 162, 92, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, h * 0.18, 170 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF0CC';
        ctx.beginPath();
        ctx.arc(px, h * 0.17, 6 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Warm wood cafe floor
      const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
      floor.addColorStop(0, '#271B15');
      floor.addColorStop(1, '#120D0B');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      return { groundY: h * 0.87, rimSide: 1, rimIntensity: 0.6, warmth: 0.62 };
    }

    case 'acoustic_stage':
    case 'piano_studio': {
      const isPiano = envId === 'piano_studio';
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, isPiano ? '#121520' : '#080C16');
      bg.addColorStop(0.65, isPiano ? '#1E212E' : '#111829');
      bg.addColorStop(1, '#090C14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Refined architectural wood/acoustic wall slats
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let x = w * 0.08; x < w * 0.92; x += 48 * s) {
        ctx.fillRect(x, h * 0.06, 12 * s, h * 0.68);
      }

      // Focused overhead concert / studio key spotlight cone
      const spot = ctx.createRadialGradient(w * 0.5, h * 0.12, 16 * s, w * 0.5, h * 0.54, w * 0.44);
      spot.addColorStop(0, isPiano ? 'rgba(242, 212, 172, 0.26)' : 'rgba(206, 222, 248, 0.24)');
      spot.addColorStop(0.55, 'rgba(180, 198, 228, 0.07)');
      spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      // Polished dark wood stage floor
      const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
      floor.addColorStop(0, isPiano ? '#231A16' : '#141926');
      floor.addColorStop(1, '#0A0D14');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      ctx.fillStyle = 'rgba(220, 230, 245, 0.12)';
      ctx.fillRect(0, h * 0.74, w, 2 * s);
      return { groundY: h * 0.87, rimSide: 0, rimIntensity: 0.72, warmth: isPiano ? 0.52 : 0.36 };
    }

    case 'romantic_park': {
      // Golden-hour lakeside romantic park with blossom trees, vintage lamps, stone walkway & drifting petals
      const horizonY = h * 0.62;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      if (lighting === 'night_blue') {
        sky.addColorStop(0, '#0D172C');
        sky.addColorStop(0.65, '#223254');
        sky.addColorStop(1, '#3F4B6C');
      } else {
        sky.addColorStop(0, '#2C3F62');
        sky.addColorStop(0.42, '#7D6A7E');
        sky.addColorStop(0.76, '#DA9E7B');
        sky.addColorStop(1, '#F7D7B2');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 4);

      // Soft golden sun glow
      const sun = ctx.createRadialGradient(w * 0.52, horizonY - 26 * s, 10 * s, w * 0.52, horizonY - 20 * s, w * 0.38);
      sun.addColorStop(0, 'rgba(255, 244, 214, 0.72)');
      sun.addColorStop(0.48, 'rgba(244, 186, 134, 0.22)');
      sun.addColorStop(1, 'rgba(244, 186, 134, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, horizonY + 80 * s);

      // Shimmering park lake
      const lake = ctx.createLinearGradient(0, horizonY, 0, h * 0.72);
      lake.addColorStop(0, '#B08578');
      lake.addColorStop(1, '#3B4258');
      ctx.fillStyle = lake;
      ctx.fillRect(0, horizonY, w, h * 0.12);

      // Layered park trees & blossom foliage along left and right edges
      const drawTree = (tx: number, scaleT: number, blossom: boolean) => {
        ctx.fillStyle = '#2B2226';
        ctx.fillRect(tx - 9 * s * scaleT, horizonY - 110 * s * scaleT, 18 * s * scaleT, 185 * s * scaleT);
        const foliage = blossom ? '#C98A92' : '#2E433E';
        const highlight = blossom ? '#F2BDC2' : '#4E6B5C';
        for (const [ox, oy, r] of [
          [-38, -120, 56],
          [34, -128, 52],
          [0, -158, 64],
        ] as const) {
          ctx.fillStyle = foliage;
          ctx.beginPath();
          ctx.arc(tx + ox * s * scaleT, horizonY + oy * s * scaleT, r * s * scaleT, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = highlight;
          ctx.beginPath();
          ctx.arc(tx + (ox - 8) * s * scaleT, horizonY + (oy - 10) * s * scaleT, r * 0.55 * s * scaleT, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      drawTree(w * 0.11, 1.05, true);
      drawTree(w * 0.89, 1.0, true);
      drawTree(w * 0.28, 0.62, false);
      drawTree(w * 0.74, 0.58, false);

      // Park lawn & stone promenade ground plane
      const lawn = ctx.createLinearGradient(0, h * 0.69, 0, h);
      lawn.addColorStop(0, '#2A3A35');
      lawn.addColorStop(0.32, '#34363E');
      lawn.addColorStop(1, '#1B1E28');
      ctx.fillStyle = lawn;
      ctx.fillRect(0, h * 0.69, w, h * 0.31);

      // Warm stone walkway strip
      ctx.fillStyle = '#4B4548';
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.74);
      ctx.lineTo(w * 0.86, h * 0.74);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Vintage warm park lamp posts
      for (const lx of [w * 0.22, w * 0.78]) {
        ctx.strokeStyle = '#222630';
        ctx.lineWidth = 4 * s;
        ctx.beginPath();
        ctx.moveTo(lx, h * 0.74);
        ctx.lineTo(lx, h * 0.34);
        ctx.stroke();
        const lg = ctx.createRadialGradient(lx, h * 0.34, 4 * s, lx, h * 0.34, 88 * s);
        lg.addColorStop(0, 'rgba(255, 232, 178, 0.78)');
        lg.addColorStop(1, 'rgba(255, 212, 148, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, h * 0.34, 88 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gently drifting blossom petals
      ctx.fillStyle = 'rgba(252, 206, 214, 0.78)';
      for (let i = 0; i < 14; i++) {
        const px = ((i * 117 + time * (22 + (i % 4) * 6)) % (w + 40)) - 20;
        const py = ((i * 63 + time * (16 + (i % 3) * 5) + Math.sin(time * 2 + i) * 14) % (h * 0.82)) + h * 0.05;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(time * 1.4 + i);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5 * s, 2.3 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return { groundY: h * 0.87, rimSide: 1, rimIntensity: 0.72, warmth: 0.72 };
    }

    case 'cafe_terrace': {
      // Cozy outdoor bistro terrace with warm twilight sky, striped awning, Edison string lights & wood deck
      const horizonY = h * 0.6;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#18243E');
      sky.addColorStop(0.55, '#4A435C');
      sky.addColorStop(1, '#B87C64');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 10);

      // Distant warm city cafe street silhouette
      drawCitySkyline(ctx, w, h, horizonY + 12, 42, time, beatPulse * 0.25, 0.75);

      // Bistro brick facade on left
      ctx.fillStyle = '#2B1F22';
      ctx.fillRect(0, h * 0.14, w * 0.24, h * 0.62);
      ctx.fillStyle = 'rgba(255, 214, 152, 0.28)';
      ctx.fillRect(w * 0.04, h * 0.24, w * 0.14, h * 0.28);

      // Striped bistro awning along top-left
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#6E2D32' : '#E7DCCB';
        ctx.fillRect(i * (w * 0.045), 0, w * 0.045, h * 0.12);
      }

      // Warm overhead Edison string lights catenary curve
      ctx.strokeStyle = '#241D20';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.12);
      ctx.quadraticCurveTo(w * 0.62, h * 0.26, w, h * 0.1);
      ctx.stroke();
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const bx = w * 0.24 + (w * 0.76) * t;
        const by = (1 - t) * (1 - t) * (h * 0.12) + 2 * (1 - t) * t * (h * 0.26) + t * t * (h * 0.1);
        const bg = ctx.createRadialGradient(bx, by, 2, bx, by, 44 * s);
        bg.addColorStop(0, 'rgba(255, 232, 174, 0.85)');
        bg.addColorStop(1, 'rgba(255, 198, 122, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, 44 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF5D6';
        ctx.beginPath();
        ctx.arc(bx, by, 4.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Terrace balustrade railing
      ctx.strokeStyle = '#382B26';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(w * 0.24, h * 0.62);
      ctx.lineTo(w, h * 0.62);
      ctx.stroke();

      // Warm hardwood terrace deck
      const deck = ctx.createLinearGradient(0, h * 0.72, 0, h);
      deck.addColorStop(0, '#3C2A20');
      deck.addColorStop(1, '#1A120E');
      ctx.fillStyle = deck;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      return { groundY: h * 0.87, rimSide: 1, rimIntensity: 0.66, warmth: 0.74 };
    }

    case 'train_station_platform': {
      // Cinematic twilight commuter platform with overhead shelter, glowing sign & passing warm train streak
      const horizonY = h * 0.62;
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#0C1426');
      sky.addColorStop(0.6, '#23304C');
      sky.addColorStop(1, '#584E64');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 4);

      // Station canopy roof & steel columns
      ctx.fillStyle = '#171E2E';
      ctx.fillRect(0, 0, w, h * 0.13);
      for (const px of [w * 0.16, w * 0.84]) {
        ctx.fillStyle = '#1D2538';
        ctx.fillRect(px - 8 * s, h * 0.13, 16 * s, h * 0.62);
      }

      // Glowing platform LED sign board
      ctx.fillStyle = '#141B29';
      ctx.fillRect(w * 0.36, h * 0.16, w * 0.28, h * 0.08);
      ctx.strokeStyle = '#3E5072';
      ctx.lineWidth = 2 * s;
      ctx.strokeRect(w * 0.36, h * 0.16, w * 0.28, h * 0.08);
      ctx.fillStyle = '#F2C98A';
      ctx.font = `600 ${Math.round(14 * s)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('PLATFORM 02 · DEPARTURE', w * 0.5, h * 0.21);

      // Soft warm passing train light streak in background
      const streakX = ((time * 160) % (w * 1.6)) - w * 0.3;
      const trGrad = ctx.createLinearGradient(streakX - 180 * s, 0, streakX + 180 * s, 0);
      trGrad.addColorStop(0, 'rgba(255, 212, 148, 0)');
      trGrad.addColorStop(0.5, 'rgba(255, 212, 148, 0.28)');
      trGrad.addColorStop(1, 'rgba(255, 212, 148, 0)');
      ctx.fillStyle = trGrad;
      ctx.fillRect(0, h * 0.48, w, h * 0.14);

      // Platform concrete floor with subtle safety yellow line
      const floor = ctx.createLinearGradient(0, h * 0.72, 0, h);
      floor.addColorStop(0, '#282F3F');
      floor.addColorStop(1, '#121622');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.fillStyle = 'rgba(232, 194, 88, 0.52)';
      ctx.fillRect(0, h * 0.745, w, 5 * s);
      return { groundY: h * 0.87, rimSide: -1, rimIntensity: 0.62, warmth: 0.42 };
    }

    case 'cozy_living_room': {
      // Warm home living room with family photo gallery wall, pendant lamp, sunlit terrace window & hardwood floor
      const wall = ctx.createLinearGradient(0, 0, 0, h * 0.74);
      wall.addColorStop(0, '#241E1C');
      wall.addColorStop(1, '#342924');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h * 0.74);

      // Warm sunlit terrace window on left
      const wx = w * 0.07;
      const wy = h * 0.1;
      const ww = w * 0.28;
      const wh = h * 0.54;
      const winG = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      winG.addColorStop(0, '#5B7494');
      winG.addColorStop(0.7, '#DFB48B');
      winG.addColorStop(1, '#F6DEC0');
      ctx.fillStyle = winG;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = '#4A3326';
      ctx.lineWidth = 6 * s;
      ctx.strokeRect(wx, wy, ww, wh);

      // Framed family memories on back wall
      for (const [fx, fy, fw, fh] of [
        [w * 0.44, h * 0.18, 86 * s, 68 * s],
        [w * 0.54, h * 0.15, 74 * s, 92 * s],
        [w * 0.63, h * 0.2, 82 * s, 64 * s],
      ]) {
        ctx.fillStyle = '#4A3426';
        ctx.fillRect(fx, fy, fw, fh);
        ctx.fillStyle = '#EBDCC8';
        ctx.fillRect(fx + 6 * s, fy + 6 * s, fw - 12 * s, fh - 12 * s);
      }

      // Warm ceiling pendant lamp glow
      const glow = ctx.createRadialGradient(w * 0.55, h * 0.12, 8 * s, w * 0.55, h * 0.22, 240 * s);
      glow.addColorStop(0, 'rgba(255, 224, 166, 0.44)');
      glow.addColorStop(1, 'rgba(255, 200, 128, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Cozy sofa silhouette on right midground
      ctx.fillStyle = '#3B302C';
      ctx.beginPath();
      ctx.roundRect(w * 0.68, h * 0.56, w * 0.26, h * 0.19, 12 * s);
      ctx.fill();

      // Warm hardwood floor
      const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
      floor.addColorStop(0, '#3D2A1E');
      floor.addColorStop(1, '#1B130E');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      return { groundY: h * 0.87, rimSide: -1, rimIntensity: 0.64, warmth: 0.76 };
    }

    case 'warm_home_window':
    case 'modest_room':
    default: {
      const isWarm = envId === 'warm_home_window' || lighting === 'sunset_amber' || lighting === 'morning_soft';
      const wall = ctx.createLinearGradient(0, 0, w, h * 0.74);
      wall.addColorStop(0, isWarm ? '#1A2130' : '#0E1526');
      wall.addColorStop(1, isWarm ? '#252630' : '#151E30');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h * 0.74);

      // Proportional wooden window on left-third
      const wx = w * 0.08;
      const wy = h * 0.1;
      const ww = w * 0.34;
      const wh = h * 0.5;
      const winSky = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lighting === 'morning_soft') {
        winSky.addColorStop(0, '#3D5678');
        winSky.addColorStop(0.7, '#D8B190');
        winSky.addColorStop(1, '#F1D6B8');
      } else if (isWarm) {
        winSky.addColorStop(0, '#1B2742');
        winSky.addColorStop(0.65, '#6C5452');
        winSky.addColorStop(1, '#C98F6A');
      } else {
        winSky.addColorStop(0, '#091122');
        winSky.addColorStop(1, '#1F2F4C');
      }
      ctx.fillStyle = winSky;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = '#3E2A1E';
      ctx.lineWidth = 6 * s;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.52);
      ctx.lineTo(wx + ww, wy + wh * 0.52);
      ctx.stroke();

      // Gently swaying sheer curtain
      const sway = Math.sin(time * 1.3) * 10 * s;
      ctx.fillStyle = 'rgba(232, 224, 212, 0.22)';
      ctx.beginPath();
      ctx.moveTo(wx - 4 * s, wy);
      ctx.lineTo(wx + ww * 0.26, wy);
      ctx.quadraticCurveTo(wx + ww * 0.2 + sway, wy + wh * 0.6, wx + ww * 0.24 + sway, wy + wh + 14 * s);
      ctx.lineTo(wx - 4 * s, wy + wh + 14 * s);
      ctx.closePath();
      ctx.fill();

      // V3.2/V3.4 Late-night 02:00 glowing digital wall clock & dim bedside lamp for midnight loneliness scenes
      if (extraHints?.lateNightClockHint) {
        const cx = w * 0.76;
        const cy = h * 0.22;
        ctx.fillStyle = '#0A0F1A';
        ctx.strokeStyle = '#2B3A54';
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.roundRect(cx - 56 * s, cy - 24 * s, 112 * s, 48 * s, 8 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8FB9FF';
        ctx.font = `700 ${Math.round(24 * s)}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const colonOn = Math.floor(time * 1.5) % 2 === 0;
        ctx.fillText(colonOn ? '02:00' : '02 00', cx, cy + 1 * s);
      }

      // Solid wooden room floor plane
      const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
      floor.addColorStop(0, '#271D17');
      floor.addColorStop(1, '#120E0C');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      ctx.fillStyle = '#3B2B22';
      ctx.fillRect(0, h * 0.74, w, 4 * s);

      return { groundY, rimSide: -1, rimIntensity: 0.62, warmth: isWarm ? 0.54 : 0.34 };
    }
  }
}

/**
 * Computes camera scale, horizontal offset, and vertical anchor so EVERY shot type
 * frames the artist properly:
 * - `establishing`, `wide`, `full_body` ALWAYS keep full legs + shoes + contact shadow inside frame!
 * - `medium_close_up`, `close_up`, `extreme_close_up` frame cleanly around chest & expressive head.
 */
export function computeCameraTransform(
  w: number,
  h: number,
  shot: CameraShotType,
  movement: CameraMovementType,
  progress: number,
): { zoom: number; panX: number; panY: number; charScaleFactor: number; anchorYOffset: number } {
  const p = clamp(progress, 0, 1);
  let zoom = 1;
  let panX = 0;
  let panY = 0;

  if (movement === 'dolly_in') zoom = 1 + smoothstep(0, 1, p) * 0.1;
  else if (movement === 'dolly_out') zoom = 1.1 - smoothstep(0, 1, p) * 0.1;
  else if (movement === 'slow_pan') panX = (p - 0.5) * w * 0.05;
  else if (movement === 'subtle_tracking') panX = Math.sin(p * Math.PI) * w * 0.03;

  // Rig height from root (y=0) to crown of head is ~404u.
  // In a 720px tall frame, groundY = 626px (h * 0.87), leaving ~550px headroom above feet.
  // Scale 1.15 -> 464px tall -> entire body head-to-shoes fits with generous cinema headroom!
  switch (shot) {
    case 'establishing':
      return { zoom, panX, panY, charScaleFactor: 0.82, anchorYOffset: 0 };
    case 'wide':
      return { zoom, panX, panY, charScaleFactor: 0.96, anchorYOffset: 0 };
    case 'full_body':
      return { zoom, panX, panY, charScaleFactor: 1.14, anchorYOffset: 0 };
    case 'medium_full':
      return { zoom, panX, panY, charScaleFactor: 1.38, anchorYOffset: h * 0.11 };
    case 'medium':
      return { zoom, panX, panY, charScaleFactor: 1.65, anchorYOffset: h * 0.24 };
    case 'medium_close_up':
      return { zoom, panX, panY, charScaleFactor: 1.92, anchorYOffset: h * 0.44 };
    case 'close_up':
      return { zoom, panX, panY, charScaleFactor: 2.25, anchorYOffset: h * 0.68 };
    case 'extreme_close_up':
      return { zoom, panX, panY, charScaleFactor: 2.65, anchorYOffset: h * 0.88 };
  }
}

/**
 * V2.2 Foreground 3rd Depth Layer + Directional Lighting Integration Wash
 * Gives every environment genuine 3-layer cinematic depth (background -> character/midground -> foreground framing/light).
 */
function drawForegroundDepthAndLighting(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  envId: EnvironmentId,
  lighting: LightingPreset,
  time: number,
): void {
  const s = Math.min(w / 1280, h / 720);
  ctx.save();

  // Subtle ambient dust motes / atmospheric depth particles
  const particleColor =
    lighting === 'sunset_amber' || lighting === 'warm_lamp' || lighting === 'morning_soft'
      ? 'rgba(255, 224, 172, 0.22)'
      : 'rgba(186, 212, 255, 0.18)';
  ctx.fillStyle = particleColor;
  for (let i = 0; i < 10; i++) {
    const px = ((i * 157 + time * (8 + (i % 4) * 3)) % (w + 40)) - 20;
    const py = ((i * 97 + Math.sin(time * 0.7 + i) * 24) % (h * 0.78)) + h * 0.06;
    ctx.beginPath();
    ctx.arc(px, py, (1.6 + (i % 3) * 0.8) * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft foreground environmental framing & directional light wash integrating character into scene
  if (envId === 'warm_home_window' || envId === 'modest_room') {
    const ray = ctx.createLinearGradient(w * 0.08, h * 0.14, w * 0.65, h * 0.85);
    ray.addColorStop(
      0,
      lighting === 'morning_soft' || lighting === 'sunset_amber'
        ? 'rgba(255, 214, 152, 0.16)'
        : 'rgba(130, 170, 232, 0.12)',
    );
    ray.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.12);
    ctx.lineTo(w * 0.44, h * 0.12);
    ctx.lineTo(w * 0.78, h * 0.92);
    ctx.lineTo(w * 0.22, h * 0.92);
    ctx.closePath();
    ctx.fill();
  } else if (envId === 'cafe_evening') {
    // Warm foreground lamp bokeh orbs in corners for real 3-layer depth
    const b1 = ctx.createRadialGradient(w * 0.06, h * 0.14, 2, w * 0.06, h * 0.14, 96 * s);
    b1.addColorStop(0, 'rgba(255, 206, 134, 0.2)');
    b1.addColorStop(1, 'rgba(255, 206, 134, 0)');
    ctx.fillStyle = b1;
    ctx.beginPath();
    ctx.arc(w * 0.06, h * 0.14, 96 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (envId === 'acoustic_stage' || envId === 'piano_studio') {
    // Subtle stage key rim haze wash
    const haze = ctx.createRadialGradient(w * 0.5, h * 0.18, 12 * s, w * 0.5, h * 0.48, w * 0.38);
    haze.addColorStop(0, envId === 'piano_studio' ? 'rgba(246, 214, 168, 0.14)' : 'rgba(186, 210, 255, 0.13)');
    haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);
  } else if (envId === 'city_rain_street') {
    // Subtle cool wet-street foreground sheen
    const mist = ctx.createLinearGradient(0, h * 0.78, 0, h);
    mist.addColorStop(0, 'rgba(120, 162, 224, 0)');
    mist.addColorStop(1, 'rgba(84, 126, 196, 0.14)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
  }

  ctx.restore();
}

/**
 * V2.3 Genuine Cinematic Supporting Shots (Section 2C):
 * Renders poetic environmental details & symbolic close-ups during instrumental breaks
 * and transitions so Hybrid Music Videos feel like an official production rather than
 * repeating the artist standing stiffly on every beat.
 */
export function drawCinematicSupportingShot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: SupportShotKind,
  envId: EnvironmentId,
  lighting: LightingPreset,
  time: number,
  beatPulse: number,
): void {
  const s = Math.min(w / 1280, h / 720);
  ctx.save();
  try {
    // Draw matching environment backdrop first for seamless color continuity
    drawCinematicEnvironment(ctx, w, h, envId, lighting, time, beatPulse);

    if (kind === 'rain_window_drops') {
      // Intimate macro raindrop glass pane with warm out-of-focus city bokeh
      ctx.fillStyle = 'rgba(7, 13, 28, 0.45)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 119 + 70) % 92) * 0.01 * w;
        const by = ((i * 67 + 45) % 68) * 0.01 * h;
        const br = (22 + (i % 4) * 16) * s;
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
        const warm = i % 3 !== 0;
        g.addColorStop(0, warm ? 'rgba(248, 202, 134, 0.42)' : 'rgba(138, 178, 240, 0.34)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wooden mullion window cross-bars in foreground
      ctx.fillStyle = '#18141A';
      ctx.fillRect(w * 0.485, 0, w * 0.03, h);
      ctx.fillRect(0, h * 0.48, w, h * 0.035);
      // Trickling rain beads on glass
      for (let d = 0; d < 28; d++) {
        const dx = ((d * 83 + 29) % 96) * 0.01 * w;
        const speed = 18 + (d % 5) * 9;
        const dy = ((d * 47 + time * speed) % (h + 40)) - 20;
        ctx.strokeStyle = 'rgba(215, 232, 255, 0.28)';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 22 * s);
        ctx.lineTo(dx, dy);
        ctx.stroke();
        ctx.fillStyle = 'rgba(232, 242, 255, 0.52)';
        ctx.beginPath();
        ctx.ellipse(dx, dy, 2.4 * s, 3.6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'symbolic_photo_closeup') {
      // Warm tabletop close-up with framed memory photograph & golden lamp light
      ctx.fillStyle = 'rgba(9, 10, 16, 0.56)';
      ctx.fillRect(0, 0, w, h);
      const tableGrad = ctx.createLinearGradient(0, h * 0.54, 0, h);
      tableGrad.addColorStop(0, '#3C281E');
      tableGrad.addColorStop(1, '#1A110E');
      ctx.fillStyle = tableGrad;
      ctx.fillRect(0, h * 0.54, w, h * 0.46);

      // Framed keepsake photo angled gently at center
      ctx.save();
      ctx.translate(w * 0.5, h * 0.54);
      ctx.rotate(-0.07 + Math.sin(time * 0.6) * 0.01);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-138 * s, -88 * s, 286 * s, 212 * s, 10 * s);
      ctx.fill();
      ctx.fillStyle = '#5E3E29';
      ctx.strokeStyle = '#18100C';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.roundRect(-144 * s, -98 * s, 288 * s, 210 * s, 8 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F2E5D0';
      ctx.fillRect(-122 * s, -78 * s, 244 * s, 170 * s);
      // Warm horizon silhouette inside photo
      const pSky = ctx.createLinearGradient(0, -78 * s, 0, 92 * s);
      pSky.addColorStop(0, '#5A6D8E');
      pSky.addColorStop(0.65, '#DFA778');
      pSky.addColorStop(1, '#3D2E28');
      ctx.fillStyle = pSky;
      ctx.fillRect(-114 * s, -70 * s, 228 * s, 154 * s);
      ctx.fillStyle = '#2B2220';
      ctx.beginPath();
      ctx.arc(-26 * s, 8 * s, 18 * s, 0, Math.PI * 2);
      ctx.arc(28 * s, 12 * s, 16 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-52 * s, 26 * s, 104 * s, 58 * s);
      ctx.restore();
    } else if (kind === 'coffee_table_atmosphere') {
      // Steaming warm coffee cup + open notebook on cafe table with evening bokeh
      ctx.fillStyle = 'rgba(10, 8, 12, 0.36)';
      ctx.fillRect(0, 0, w, h);
      const table = ctx.createLinearGradient(0, h * 0.6, 0, h);
      table.addColorStop(0, '#442D20');
      table.addColorStop(1, '#1A110C');
      ctx.fillStyle = table;
      ctx.fillRect(0, h * 0.6, w, h * 0.4);
      // Ceramic mug
      const mx = w * 0.45;
      const my = h * 0.68;
      ctx.fillStyle = '#EAE0D2';
      ctx.strokeStyle = '#1C1615';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.roundRect(mx - 42 * s, my - 58 * s, 84 * s, 96 * s, 10 * s);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx + 44 * s, my - 12 * s, 24 * s, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      // Gently rising steam curls
      ctx.strokeStyle = 'rgba(255, 244, 228, 0.32)';
      ctx.lineWidth = 3 * s;
      for (let st = 0; st < 3; st++) {
        const sx = mx - 18 * s + st * 18 * s;
        const phase = time * 1.4 + st * 1.3;
        ctx.beginPath();
        ctx.moveTo(sx, my - 68 * s);
        ctx.bezierCurveTo(
          sx + Math.sin(phase) * 14 * s,
          my - 112 * s,
          sx - Math.cos(phase) * 14 * s,
          my - 148 * s,
          sx + Math.sin(phase * 0.8) * 10 * s,
          my - 184 * s,
        );
        ctx.stroke();
      }
      // Open notebook beside cup
      ctx.fillStyle = '#F3ECE0';
      ctx.beginPath();
      ctx.roundRect(w * 0.56, h * 0.65, 190 * s, 96 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'hands_instrument_detail') {
      // Macro close-up of acoustic wood grain, rosette soundhole & vibrating strings
      const wood = ctx.createLinearGradient(0, 0, w, h);
      wood.addColorStop(0, '#593622');
      wood.addColorStop(0.5, '#8A5634');
      wood.addColorStop(1, '#3D2316');
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.fillStyle = '#120B08';
      ctx.beginPath();
      ctx.arc(cx, cy, 138 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#DFC39B';
      ctx.lineWidth = 6 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, 152 * s, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const sy = cy - 60 * s + i * 24 * s;
        const vib = Math.sin(time * (48 + i * 7)) * (2.5 + beatPulse * 6) * s;
        ctx.strokeStyle = 'rgba(235, 224, 206, 0.85)';
        ctx.lineWidth = (1.6 + (5 - i) * 0.25) * s;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.quadraticCurveTo(cx, sy + vib, w, sy);
        ctx.stroke();
      }
    } else if (kind === 'sunrise_horizon_detail') {
      // Wide golden horizon light beams & drifting clouds
      const beam = ctx.createRadialGradient(w * 0.54, h * 0.58, 12 * s, w * 0.54, h * 0.58, w * 0.58);
      beam.addColorStop(0, 'rgba(255, 240, 208, 0.55)');
      beam.addColorStop(0.4, 'rgba(240, 182, 126, 0.2)');
      beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, w, h);
    } else {
      // 'city_skyline_lights': dramatic night city bokeh & rain reflection cutaway
      for (let i = 0; i < 16; i++) {
        const bx = ((i * 97 + time * 6) % (w + 80)) - 40;
        const by = h * 0.2 + ((i * 53) % 45) * 0.01 * h;
        const br = (16 + (i % 4) * 14) * s;
        const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(246, 204, 134, 0.44)' : 'rgba(130, 174, 240, 0.34)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawForegroundDepthAndLighting(ctx, w, h, envId, lighting, time);
  } finally {
    ctx.restore();
  }
}


export interface RenderV21Options {
  project: StudioProject;
  showSubtitles: boolean;
  idlePosterMode?: boolean;
  branding?: BrandingConfig;
  customLogoImage?: HTMLImageElement | null;
  debugSkeleton?: boolean;
  isExporting?: boolean;
}

/**
 * Glitch-Safe V2.1 Storyboard Renderer for all new Studio V2.1 songs (and Activity Studio preview).
 */
export function renderStudioV21Frame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  audio: AudioFrameMetrics,
  options: RenderV21Options,
): void {
  const { project } = options;
  const master = audio.masterClock;
  const masterTime = Number.isFinite(master?.time) ? master!.time : Number.isFinite(time) ? time : 0;
  const sceneState = getActiveSceneForProject(masterTime, project);
  const activeV21 =
    project.storyboardV21?.find(
      (sc) => sc.index === sceneState.scene.index || sc.id === sceneState.scene.id,
    ) ??
    project.storyboardV21?.[Math.max(0, sceneState.scene.index - 1)];
  const activeScene: Partial<StoryboardSceneV21> = activeV21 ?? (sceneState.scene as Partial<StoryboardSceneV21>);
  const activeLyric = getActiveLyricState(masterTime, project.lyrics);

  const autoVisemes = getCachedVisemesV21(project);
  const lipSync = evaluateLipSyncAtTime(masterTime, {
    vocalIntervals: project.vocalIntervals,
    visemes: autoVisemes,
    manualVisemes: project.manualVisemes,
    masterClock: master,
  });

  const sceneRole = activeScene.sceneRole ?? (activeScene.id === 'intro' ? 'OPENING' : activeScene.id === 'outro' ? 'ENDING' : undefined);
  const isRoleSilent =
    sceneRole === 'INSTRUMENTAL' ||
    sceneRole === 'CINEMATIC_SUPPORT' ||
    sceneRole === 'OPENING' ||
    sceneRole === 'ENDING';

  // Respect scene-level lipSyncEnabled flag & strict silence/instrumental/support closure
  const effectiveLipSync =
    activeScene.lipSyncEnabled === false || isRoleSilent
      ? { ...lipSync, vocalState: 'instrumental' as const, primaryViseme: 'REST' as const, openness: 0 }
      : lipSync;

  const isPerformanceRole = sceneRole === 'PERFORMANCE';
  const emotionalIntensity =
    typeof activeScene.emotionalIntensity === 'number'
      ? activeScene.emotionalIntensity
      : isPerformanceRole
        ? 0.86
        : activeScene.id?.includes('chorus')
          ? 0.85
          : 0.55;

  const guitar = evaluateGuitarPerformanceAtTime(masterTime, {
    guitarSegments: project.guitarSegments,
    chordTimeline: project.chordTimeline,
    masterClock: master,
    vocalState: effectiveLipSync.vocalState,
    bpm: project.bpm,
  });

  const bodyMotion = computeBeatBodyMotion(masterTime, {
    masterClock: master,
    vocalState: effectiveLipSync.vocalState,
    guitarActivity: project.instrument === 'acoustic-guitar' ? guitar.activity : isPerformanceRole ? 0.65 : 0.35,
    emotionIntensity: emotionalIntensity,
  });

  const envId: EnvironmentId = activeScene.environmentId ?? 'modest_room';
  const activityId: ActivityId = activeScene.activityId ?? 'standing';
  const expression: CharacterEmotion = activeScene.expression ?? 'neutral';
  const wardrobe: WardrobeStyle = activeScene.wardrobe ?? project.wardrobeStyle ?? 'canonical-navy';
  const cameraShot: CameraShotType = activeScene.cameraShot ?? (activityId === 'singing' ? 'medium' : 'full_body');
  const cameraMovement: CameraMovementType =
    activeScene.cameraMovement ?? (activityId === 'singing' ? 'static' : 'slow_pan');
  const lighting: LightingPreset = activeScene.lighting ?? 'warm_lamp';
  const beatPulse = master?.isSilence ? 0 : (master?.beatPulse ?? audio.beatPulse ?? 0);

  const isVertical = h > w;
  const baseScale = isVertical ? w / 720 : h / 720;

  ctx.clearRect(0, 0, w, h);

  if (project.visualPresentation === 'vocalist-stage') {
    const cast = project.vocalCasting?.primaryArtist ?? 'sidaps_male';
    const active = isRoleSilent ? 'none' : getActiveSingerAtTime(masterTime, project.vocalCasting);
    renderVocalistStage(ctx, w, h, options.idlePosterMode ? 0 : masterTime, cast, active,
      options.idlePosterMode ? undefined : effectiveLipSync, options.idlePosterMode ? 0 : beatPulse);
  } else {
  // Guaranteed save/restore balance inside try/finally to eliminate canvas state leaks/glitches
  ctx.save();
  try {
    const cam = computeCameraTransform(w, h, cameraShot, cameraMovement, sceneState.progress);
    ctx.translate(w * 0.5 + cam.panX, h * 0.5 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-w * 0.5, -h * 0.5);

    if (sceneRole === 'CINEMATIC_SUPPORT' && activeScene.supportShotKind) {
      drawCinematicSupportingShot(
        ctx,
        w,
        h,
        activeScene.supportShotKind,
        envId,
        lighting,
        masterTime,
        beatPulse,
      );
    } else {
      const envMeta = drawCinematicEnvironment(ctx, w, h, envId, lighting, masterTime, beatPulse, {
        lateNightClockHint: Boolean(activeScene.lateNightClockHint),
        walkingScene: activityId === 'walking',
      });

      const charX =
        activityId === 'playing_piano' || activityId === 'working' || activityId === 'sitting_at_desk'
          ? w * 0.44
          : w * 0.5;
      const charY = envMeta.groundY + cam.anchorYOffset;
      const charScale = baseScale * cam.charScaleFactor;
      const vocalActiveNow = effectiveLipSync.openness > 0.03 || effectiveLipSync.vocalState === 'singing';
      const primaryArtist = project.vocalCasting?.primaryArtist ?? 'sidaps_male';
      const activeSinger = getActiveSingerAtTime(
        masterTime,
        project.vocalCasting,
        primaryArtist === 'sidaps_duet' ? undefined : activeScene.activeSinger,
      );

      const commonCharParams = {
        x: charX,
        y: charY,
        scale: charScale,
        time: masterTime,
        wind: activeScene.windStrength ?? 0.22,
        emotion: expression,
        vocalOpenness: effectiveLipSync.openness,
        viseme: effectiveLipSync,
        facing:
          activityId === 'looking_through_window'
            ? -0.72
            : activityId === 'playing_piano' || activityId === 'working' || activityId === 'sitting_at_desk'
              ? 0.58
              : isPerformanceRole
                ? 0.08
                : 0.18,
        rimSide: envMeta.rimSide,
        rimIntensity: isPerformanceRole ? Math.min(1, envMeta.rimIntensity + 0.16) : envMeta.rimIntensity,
        warmth: envMeta.warmth,
        eyesClosed: bodyMotion.emotionalEyeClose,
        gazeOffset: bodyMotion.gazeOffset,
        headNodRad: bodyMotion.headNodRad,
        bodySwayX: bodyMotion.bodySwayX,
        wardrobe,
      };

      const hasMultiCharacters = Boolean(activeScene.characters && activeScene.characters.length >= 2);
      const isDuetScene = primaryArtist === 'sidaps_duet' && (isPerformanceRole || hasMultiCharacters);

      if (isDuetScene || (!isPerformanceRole && hasMultiCharacters)) {
        const duetFallbackChars =
          activeScene.characters && activeScene.characters.length >= 2
            ? activeScene.characters
            : [
                {
                  characterId: 'sidaps_artist' as const,
                  role: 'protagonist' as const,
                  xNorm: 0.4,
                  facing: 0.3,
                  bodyOrientation: 'three_quarter_right' as const,
                  gazeTarget: 'camera' as const,
                  expression,
                  wardrobe,
                  zOrder: 2,
                },
                {
                  characterId: 'female_partner' as const,
                  role: 'romantic_partner' as const,
                  xNorm: 0.6,
                  facing: -0.3,
                  bodyOrientation: 'three_quarter_left' as const,
                  gazeTarget: 'camera' as const,
                  expression: activeScene.femaleExpression ?? 'soft_smile',
                  wardrobe: activeScene.femaleWardrobe ?? 'evening_navy_dress',
                  zOrder: 1,
                },
              ];

        renderMultiCharacterScene(ctx, {
          frameWidth: w,
          frameHeight: h,
          groundY: charY,
          charScale,
          time: masterTime,
          interaction: activeScene.interactionType ?? 'looking_at_each_other',
          characters: duetFallbackChars,
          artistParams: commonCharParams,
          artistWardrobe: wardrobe,
          femaleWardrobe: activeScene.femaleWardrobe ?? 'romantic_cream_dress',
          femaleExpression: activeScene.femaleExpression ?? 'soft_smile',
          rimSide: envMeta.rimSide,
          rimIntensity: envMeta.rimIntensity,
          debugSkeleton: Boolean(options.debugSkeleton && !options.isExporting),
          isExporting: Boolean(options.isExporting),
          primaryArtist,
          activeSinger: isRoleSilent ? 'none' : activeSinger,
          vocalLipSync: effectiveLipSync,
        });
      } else if (primaryArtist === 'sidaps_female') {
        renderFemaleSidapsActivity(ctx, {
          activity: activityId,
          femaleWardrobe: activeScene.femaleWardrobe ?? 'romantic_cream_dress',
          femaleEmotion: activeScene.femaleExpression,
          bodyOrientation: activeScene.bodyOrientation,
          gazeTarget: activeScene.gazeTarget,
          guitar,
          beatPulse,
          bpm: project.bpm,
          beatPhase: master?.beatPhase,
          gestureStyle: activeScene.gestureStyle,
          emotionalIntensity,
          isVocalActive: vocalActiveNow,
          walkSpeed: activityId === 'walking' ? 0.92 : 0,
          params: commonCharParams,
        });
      } else {
        const cue = activeLyric?.cue;
        const phraseEnd = cue?.words?.at(-1)?.end ?? cue?.end;
        const phrasePhase = cue && phraseEnd !== undefined
          ? clamp((masterTime - cue.start) / Math.max(0.15, phraseEnd - cue.start), 0, 1)
          : 0;
        const gestureAmount = cue
          ? smoothstep(0, 0.28, phrasePhase) * (1 - smoothstep(0.46, 0.99, phrasePhase))
            * (0.86 + 0.12 * Math.sin(cue.id * 2.39))
          : project.lyrics.length > 0 ? 0 : undefined;
        renderSidapsActivity(ctx, {
          activity: activityId,
          wardrobe,
          bodyOrientation: activeScene.bodyOrientation,
          gazeTarget: activeScene.gazeTarget,
          guitar,
          beatPulse,
          bpm: project.bpm,
          gestureAmount,
          gestureStyle: activeScene.gestureStyle,
          emotionalIntensity,
          isVocalActive: vocalActiveNow,
          walkSpeed: activityId === 'walking' ? 0.92 : 0,
          debugSkeleton: Boolean(options.debugSkeleton && !options.isExporting),
          isExporting: Boolean(options.isExporting),
          params: commonCharParams,
        });
      }

      // V2.2 3rd Depth Layer: foreground framing, atmospheric particles & scene lighting integration
      drawForegroundDepthAndLighting(ctx, w, h, envId, lighting, masterTime);
    }
  } finally {
    ctx.restore();
  }

  }

  // Cinematic film grade & fade envelope
  drawCinematicPostGrade(
    ctx,
    w,
    h,
    lighting === 'morning_soft' || lighting === 'sunset_amber' ? 0.38 : 0.16,
    options.idlePosterMode ? 1 : sceneState.fadeFromBlack,
    sceneState.fadeToBlack,
  );

  // Permanent 3-Stage Centered Cinematic Opening ("KEKASIH DALAM RAHASIA" Standard)
  // Drawn AFTER fadeFromBlack so Stage 1 ("SIDAPSMUSIC PRESENTS") and Stage 2 (centered title)
  // are 100% crisp and luminous in both Preview and Final MP4 Export.
  drawCinematicOpening(ctx, w, h, masterTime, {
    title: project.title,
    artist: project.artist,
    duration: project.duration,
    lyrics: project.lyrics,
    vocalActiveRegions: project.musicReport?.vocalActiveRegions,
    idlePosterMode: options.idlePosterMode,
  });

  // Universal silver watermark
  drawSidapsWatermark(
    ctx,
    w,
    h,
    options.branding ?? project.branding ?? DEFAULT_BRANDING_CONFIG,
    options.customLogoImage,
  );

  // Synced subtitles (default crisp 1-2 line natural mode; optional word karaoke when validated & enabled)
  if (options.showSubtitles && !options.idlePosterMode) {
    drawLyricCaption(ctx, w, h, activeLyric, project.karaokeHighlightEnabled, masterTime);
  }
}

/**
 * Dedicated Pose & Activity Verification Renderer (used by Character Studio & Visual Regression Test A-J).
 */
export function renderActivityStudioPreview(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    activity: ActivityId;
    wardrobe: WardrobeStyle;
    expression: CharacterEmotion;
    environment: EnvironmentId;
    cameraShot: CameraShotType;
    time: number;
    debugSkeleton?: boolean;
    vocalOpenness?: number;
    bodyOrientation?: 'front' | 'three_quarter_left' | 'three_quarter_right' | 'side_left' | 'side_right';
    eyesClosed?: number;
    gazeTarget?: 'camera' | 'window' | 'phone' | 'photo' | 'book' | 'laptop' | 'piano_keys' | 'guitar_neck' | 'horizon' | 'offscreen_left' | 'offscreen_right';
  },
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  try {
    const cam = computeCameraTransform(w, h, opts.cameraShot, 'static', 0.5);
    const envMeta = drawCinematicEnvironment(ctx, w, h, opts.environment, 'warm_lamp', opts.time, 0.35);
    const baseScale = h / 720;

    const charX =
      opts.activity === 'playing_piano' || opts.activity === 'working' || opts.activity === 'sitting_at_desk'
        ? w * 0.44
        : w * 0.5;
    const charY = envMeta.groundY + cam.anchorYOffset;

    renderSidapsActivity(ctx, {
      activity: opts.activity,
      wardrobe: opts.wardrobe,
      bodyOrientation: opts.bodyOrientation,
      gazeTarget: opts.gazeTarget,
      beatPulse: 0.4,
      walkSpeed: opts.activity === 'walking' ? 1.0 : 0,
      debugSkeleton: opts.debugSkeleton,
      isExporting: false,
      params: {
        x: charX,
        y: charY,
        scale: baseScale * cam.charScaleFactor,
        time: opts.time,
        wind: 0.22,
        emotion: opts.expression,
        eyesClosed: opts.eyesClosed ?? 0,
        vocalOpenness: opts.vocalOpenness ?? (opts.activity === 'singing' || opts.activity === 'holding_microphone' ? 0.55 : 0),
        bodyOrientation: opts.bodyOrientation,
        facing:
          opts.bodyOrientation === 'side_left'
            ? -0.8
            : opts.bodyOrientation === 'side_right'
              ? 0.8
              : opts.bodyOrientation === 'three_quarter_left'
                ? -0.45
                : opts.bodyOrientation === 'three_quarter_right'
                  ? 0.45
                  : opts.bodyOrientation === 'front'
                    ? 0
                    : opts.activity === 'looking_through_window'
                      ? -0.45
                      : opts.activity === 'playing_piano' || opts.activity === 'working' || opts.activity === 'sitting_at_desk'
                        ? 0.55
                        : 0.22,
        rimSide: envMeta.rimSide,
        rimIntensity: envMeta.rimIntensity,
        warmth: envMeta.warmth,
        wardrobe: opts.wardrobe,
      },
    });
  } finally {
    ctx.restore();
  }
}
