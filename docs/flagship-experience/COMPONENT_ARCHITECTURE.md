# StarX Flow — Component & Data Architecture

## 1. New Shared Flagship Foundations (`src/lib/flagship/` & `src/components/flagship/`)
- `src/lib/flagship/demoCatalog.ts`: Deterministic industry/channel/workflow datasets grounded in `INDUSTRY_REGISTRY` (`19` categories, `153` types), `CANONICAL_PLANS`, `SINGLE_PLATFORM_CHANNEL_AVAILABILITY`, and safe synthetic customer fixtures (zero backend imports that trigger server bundles on client).
- `src/lib/flagship/planRecommender.ts`: Pure deterministic function `recommendStartingPlan(input)` checking real workspace/platform/team/feature requirements from `CANONICAL_PLANS` (`Single Platform $19`, `Starter $29`, `Growth $59`, `Pro $99`, `7-day trial`) and always returning the lowest qualifying tier + verified allowances + Meta Single Platform disclosure.
- `src/components/flagship/DemoBusinessContext.tsx`: Shared React Context provider & hook `useDemoBusiness()`.
- `src/components/flagship/ExperienceNavigator.tsx`: Contextual quiet-by-default desktop chapter rail (`8` chapters) + IntersectionObserver active beat tracking.

## 2. Reused & Upgraded Homepage Scene Components (`src/components/blueprint/`)
- `HomeBlueprint.tsx`: Wrapped in `DemoBusinessProvider`, hosts `ExperienceNavigator`, unified ` HERO_CONTINUUM_RANGE = [0.0, 0.62]` + `FIBRES_CONTINUUM_RANGE = [0.555, 1.0]`, and ordered Scenes `01–15`.
- `HeroParticleBrain.tsx` & `NeuralDetailPanel.tsx`: Scene 01 (responsive right brain + Product Identity Strip), Scene 02 (3 interactive spatial annotations during dive), Scene 03 (11 interactive capability views inside `NeuralDetailPanel`), Scene 04A (scatter statement + 5 semantic particle tags).
- `EnergyFibresBlueprint.tsx`: Scene 04B (8-stage workflow annotations driven by `DemoBusinessContext` inquiry + scenario selector) & Scene 05 (upright 8-module Workspace Command Centre with reset).
- `BusinessConfigurator.tsx` (Scene 06): Iridescent spatial configurator connected to `DemoBusinessContext` + `recommendStartingPlan`.
- `CapabilitiesLiquidGlass.tsx` (Scene 07): Two alternating optical scenes (`Scene A` KB source layer selector + deterministic Q&A; `Scene B` interactive `Take over conversation` demo).
- `GlassmorphicFeatureTabs.tsx` (Scene 08): 6-module Interactive Product Laboratory.
- `IndustryScenarioTheatre.tsx` (Scene 09): Warm Editorial Ivory industry scenario stage (`Run` / `Pause` / `Stage inspect` / `Restart`) replacing simple static tabs in `SupportingCommercialBand`.
- `MobileShowcase3D.tsx` (Scene 10): Dedicated Flagship Android 3D phone & screen switcher using `DeviceStageShowcase` assets + `THREE` chassis (with pointer damping and upright inspect settling).
- `ConnectedEcosystemBand.tsx` (Scene 11) + `TrustBoundariesBand.tsx` (Scene 12) + `StartingPlanRecommenderBand.tsx` (Scene 13).
- `LiquidGlassCTA.tsx` (Scene 14) + `NimbusSpectrumFooter.tsx` (Scene 15).
