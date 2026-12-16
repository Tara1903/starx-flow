# Motion and Interaction Specification

- **Public Environment:** Preserves scroll-driven Three.js choreography, pointer-reactive Particle Brain & Backlit Configurator, and GPU-composited optical refraction. Zero deliberate navigation delays.
- **Workspace Environment:** Purposeful state transitions using Framer Motion (`motion/react`) with crisp cubic-bezier easing (`[0.22, 1, 0.36, 1]`), zero staggered table-row waterfalls on route switch, zero ambient pulsing glows or infinite decorative loops.
- **Native Mobile:** Material 3 crisp spring/tween transitions synced to Compose lifecycle, honoring system animator duration scaling.
