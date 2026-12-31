# Car Horizon

A rainy, 3.2 km city time trial. Run `npm ci` and `npm run dev` here, then open the Vite URL in a WebGL 2 browser. `npm test` checks the fixed-step driving model. `npm run build` creates a static site in `dist` for serving at the site root.

| Control | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A / D or ← / → | Steer |
| Space | Handbrake |
| C | Cockpit / chase |
| M | Toggle engine and rain sound |
| Esc | Pause / resume |
| R | Restart |

On touchscreens, use the on-screen controls in landscape. The clock starts when the car moves. Cross the start point after a full lap to see the time and local best.

The city uses seeded instanced geometry and canvas facade textures. The sky is a GPU-baked equirectangular image. All driving, rendering, reflections and procedural sound run locally in the browser; no remote GPU connection is needed at runtime.
