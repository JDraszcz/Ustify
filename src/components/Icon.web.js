import React from "react";

import { ICON_PATHS } from "./iconPaths";

// Sur le web, on rend les icônes en SVG inline : aucun fichier de police
// à charger, donc aucune dépendance au cache du navigateur.
export default function Icon({ name, size = 24, color = "#fff", style }) {
  const icon = ICON_PATHS[name] || ICON_PATHS["musical-notes"];
  // Certaines icônes (menu, add, list, chevron-back, radio…) sont des tracés fins :
  // elles doivent être rendues en stroke, pas en fill, sinon elles sont invisibles.
  const isStroke =
    icon.stroke === true || (!/[acqstz]/i.test(icon.d) && /[hHvVlL]/.test(icon.d));
  return (
    <svg
      width={size}
      height={size}
      viewBox={icon.vb}
      fill={isStroke ? "none" : color}
      stroke={isStroke ? color : "none"}
      strokeWidth={isStroke ? 36 : 0}
      strokeLinecap="round"
      style={style}
      aria-hidden="true"
    >
      <path d={icon.d} fillRule={icon.evenodd ? "evenodd" : "nonzero"} />
    </svg>
  );
}
