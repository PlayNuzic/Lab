/**
 * Random Sub-Package
 *
 * Consolidated random/randomization functionality including:
 * - Basic randomization (legacy randomize function)
 * - Random configuration management (config.js)
 * - Random menu UI (menu.js)
 * - Fractional randomization (fractional.js)
 * - Ritme aleatori de seqüències (sequence.js)
 */

// Core randomization (extracted to avoid circular dependency)
export { randomize, DEFAULT_RANGES } from './core.js';

// Random configuration management
export { applyBaseRandomConfig, updateBaseRandomConfig } from './config.js';

// Random menu UI
export { mergeRandomConfig, initRandomMenu, createRandomMenu, setupRandomMenu } from './menu.js';

// Fractional randomization
export { randomizeFractional } from './fractional.js';

// Ritme aleatori dels daus amb seqüències (omple fins al final, menys silencis que notes)
export { randomRhythm } from './sequence.js';
