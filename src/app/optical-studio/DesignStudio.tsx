"use client";

import { useState } from "react";
import { CompositionLab } from "./CompositionLab";
import { ComponentCatalog, FoundationCatalog, MotionCatalog } from "./DesignCatalog";
import { OpticalStudio } from "./OpticalStudio";
import styles from "./designStudio.module.css";

const studioSections = ["materials", "composition", "motion", "foundations", "components"] as const;
type StudioSection = (typeof studioSections)[number];
const labels: Record<StudioSection, string> = {
  materials: "Optical materials", composition: "Layers and navigation", motion: "Motion and interactions",
  foundations: "Colour, type and layout", components: "UI components",
};

export function DesignStudio({ initial }: { initial?: string }) {
  const [section, setSection] = useState<StudioSection>(() => studioSections.find((item) => item === initial) ?? "materials");
  return (
    <div className={`sx-container ${styles.studio}`}>
      <header className={styles.topline}>
        <div>
          <h1 className="sx-type-section">StarX Design Studio</h1>
          <p className="sx-type-support">Optical rendering, interface components and motion.</p>
        </div>
      </header>
      <nav className={styles.tabs} aria-label="Design Studio sections">
        {studioSections.map((id) => (
          <button key={id} type="button" className="sx-control sx-type-navigation" aria-pressed={section === id} onClick={() => setSection(id)}>{labels[id]}</button>
        ))}
      </nav>
      {section === "materials" && <OpticalStudio />}
      {section === "composition" && <CompositionLab />}
      {section === "motion" && <MotionCatalog />}
      {section === "foundations" && <FoundationCatalog />}
      {section === "components" && <ComponentCatalog />}
    </div>
  );
}
