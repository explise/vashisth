import math from './scenes/math.mjs';
import physics from './scenes/physics.mjs';
import engineering from './scenes/engineering.mjs';
import computing from './scenes/computing.mjs';
import science from './scenes/science.mjs';
export const lessons=[...physics,...math,...engineering,...computing,...science];
export const lookup=id=>lessons.find(l=>l.id===id);
