# StarX Flow — Design & Implementation Specification

## 1. Visual Architecture & Material System
- **Navigation Glass (`Navbar.tsx`, `MobileFloatingNavigation.tsx`):** Polar-white optical refraction (`OpticalSurface` SVG displacement) over dark and light scenes (`data-nav-surface`), preserving `STARX_MARK` and responsive bottom dock clearance (`>= 76px`).
- **Product Glass:** Translucent obsidian-forest panels (`rgba(10, 18, 16, 0.84)`, hairline `rgba(165, 232, 207, 0.16)`) with `-webkit-backdrop-filter` parity.
- **Sculptural Glass:** High-transmission sapphire/cyan/violet/emerald SVG + WebGL optical refraction in `CapabilitiesLiquidGlass` and `LiquidGlassCTA`.
- **Editorial Surfaces:** Warm ivory (`#F0EEE6` / `#FAF9F5`) on Scene 09 (Industry Theatre) and `/about`, mint editorial on `/industries`, clean technical white (`#FAFAFA`) on Scene 12 (Trust Boundaries) and `/security`, obsidian (`#08090A`) -> midnight indigo (`#050B44`) on pricing/recommender bands.

## 2. Hero Framing & Brain Sizing Fix (Part 7 + Founder Feedback)
- **Hero Text Column (Desktop):** Left padding `clamp(24px, 5vw, 88px)`, width constrained cleanly to `<= 42%` (`max-width: clamp(320px, 41vw, 580px)`), headline `clamp(48px, 6.1vw, 108px)` so `"Your business. / Powered by AI."` never crosses past ~`42%` viewport width at `1280×720`, `1440×900`, `1600×900`, or `1920×1080`.
- **Right-Side Particle Brain Calibration:** Aspect-compensated opening State A camera in `HeroParticleBrain` so projected anatomical silhouette occupies **~`46%–98%` X (`~51%–53%` width)** and **~`12%–91%` Y (`~78%–80%` viewport height below floating navbar)** cleanly across `16:10` and `16:9` desktop screens with generous optical gap between copy and frontal cortex.

## 3. Chromatic Spectral Discipline
- Brain & Energy Fibres preserve Emerald/Mint dominance (`#00F5A0`, `#34D399`, `#176B50`, `#A5E8CF`) accented by Cyan, Sky, Indigo, Violet, Magenta, Pink, Amber, Champagne, and Optical White.
- Scene 06 Configurator transitions cleanly out of dark command center into deep spatial navy (`#0B1020`) with glowing cyan/violet/emerald optics.
- Scene 09 Industry Theatre uses warm editorial ivory (`#F0EEE6`) with industry-distinct spectral environments (`Salons` violet/pink/champagne, `Dental` technical cyan/mint, `Fitness` navy/blue/amber, `Real Estate` ivory/forest/champagne).
