import React from 'react';
import { GpxPoint } from '../types';
import { projectPointsToSvg } from '../utils/gpx';

interface GpxScopeSvgProps {
  points: GpxPoint[];
  title: string;
}

export const GpxScopeSvg: React.FC<GpxScopeSvgProps> = ({ points, title }) => {
  const { polyline, start, end } = projectPointsToSvg(points, 280, 164, 24);

  return (
    <svg
      viewBox="0 0 280 164"
      width="100%"
      height="100%"
      role="img"
      aria-label={`Jalur vektor GPX untuk ${title}`}
      style={{ maxWidth: '280px', maxHeight: '164px' }}
    >
      <circle
        cx="140"
        cy="82"
        r="64"
        fill="none"
        stroke="var(--scope-grid)"
        strokeWidth="1"
        strokeDasharray="3 4"
      />
      {polyline && (
        <polyline
          className="gpx-scope-track-line"
          pathLength={1000}
          points={polyline}
          fill="none"
          stroke="var(--scope-track)"
          strokeWidth="2.75"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {points.length > 0 && (
        <>
          <circle
            className="gpx-scope-node"
            cx={start.x}
            cy={start.y}
            r="4.2"
            fill="var(--scope-start)"
            stroke="#070910"
            strokeWidth="1.2"
          />
          <circle
            className="gpx-scope-node"
            cx={end.x + (Math.abs(end.x - start.x) < 2 && Math.abs(end.y - start.y) < 2 ? -4 : 0)}
            cy={end.y}
            r="4.2"
            fill="var(--scope-end)"
            stroke="#070910"
            strokeWidth="1.2"
          />
        </>
      )}
    </svg>
  );
};
