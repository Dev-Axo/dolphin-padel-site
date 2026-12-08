// Slim build of the Shaders engine for the Dolphin: Padel site: only the effects the page uses, no telemetry.
import { createShader as base } from './createShader-lite.js';
import MeshGradient from 'shaders/core/MeshGradient';
import Godrays from 'shaders/core/Godrays';
import Plastic from 'shaders/core/Plastic';
import CursorRipples from 'shaders/core/CursorRipples';
import FilmGrain from 'shaders/core/FilmGrain';
import Perspective from 'shaders/core/Perspective';
import Grid from 'shaders/core/Grid';
import Vignette from 'shaders/core/Vignette';
import SolidColor from 'shaders/core/SolidColor';
import Aurora from 'shaders/core/Aurora';
import FloatingParticles from 'shaders/core/FloatingParticles';
import LiquidMetal from 'shaders/core/LiquidMetal';
export { defineShader, wgsl, transformColor } from 'shaders/std';
const BUILTIN = [MeshGradient, Godrays, Plastic, CursorRipples, FilmGrain, Perspective, Grid, Vignette, SolidColor, Aurora, FloatingParticles, LiquidMetal];
export const createShader = (canvas, preset, options = {}) =>
  base(canvas, preset, { ...options, components: [...BUILTIN, ...(options.components || [])] });
