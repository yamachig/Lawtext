import React from "react";
import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";

export const FAIcon: React.FC<{ icon: IconDefinition }> = ({ icon }) => {
    const [width, height, , , svgPathData] = icon.icon;
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ verticalAlign: "-0.15em" }}>
            {(Array.isArray(svgPathData) ? svgPathData : [svgPathData]).map(d => <path key={d} d={d} />)}
        </svg>
    );
};

export default FAIcon;
