import { useMemo } from 'react';
import { encodeQrMatrix } from '../lib/qr';

/**
 * Renders a crisp scannable camera-app QR code as pure SVG (zero external libs).
 */
export function QrCode({ value, size = 180, label }: { value: string; size?: number; label?: string }) {
  const matrix = useMemo(() => encodeQrMatrix(value), [value]);

  if (!matrix) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-lg border border-dashed p-4 text-center text-xs"
        style={{ width: size, height: size, borderColor: 'var(--cp-border)', color: 'var(--cp-muted)' }}
      >
        URL too long for compact QR — share link directly.
      </div>
    );
  }

  const quiet = 4;
  const viewSize = matrix.size + quiet * 2;
  const paths: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r]?.[c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label={label ?? `QR code for ${value}`}
      className="rounded-lg border bg-white p-1"
      style={{ borderColor: 'var(--cp-border)', shapeRendering: 'crispEdges' }}
    >
      <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
      <path d={paths.join('')} fill="#241B14" />
    </svg>
  );
}
