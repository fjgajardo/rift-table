import { useEffect, useRef, useState } from 'react';

type VideoTileProps = {
  stream: MediaStream;
  label: string;
  color: string;
  vp: number;
  muted?: boolean;
  isFocused: boolean;
  onToggleFocus: () => void;
  onAdjustVp: (delta: number) => void;
};

export function VideoTile({
  stream,
  label,
  color,
  vp,
  muted = false,
  isFocused,
  onToggleFocus,
  onAdjustVp,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [rotated, setRotated] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [fillMode, setFillMode] = useState(false);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const transform = [
    rotated ? 'rotate(180deg)' : '',
    mirrored ? 'scaleX(-1)' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={`video-tile ${isFocused ? 'is-focused' : ''}`}
      style={{ borderColor: isFocused ? color : undefined }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        onDoubleClick={onToggleFocus}
        style={{
          objectFit: fillMode ? 'cover' : 'contain',
          transform: transform || 'none',
        }}
      />

      <div className="tile-controls">
        <button
          className={rotated ? 'active' : ''}
          onClick={() => setRotated((r) => !r)}
          title="Rotate 180°"
        >
          180°
        </button>
        <button
          className={mirrored ? 'active' : ''}
          onClick={() => setMirrored((m) => !m)}
          title="Mirror horizontally"
        >
          Mirror
        </button>
        <button
          className={fillMode ? 'active' : ''}
          onClick={() => setFillMode((f) => !f)}
          title="Toggle Fit / Fill"
        >
          {fillMode ? 'Fill' : 'Fit'}
        </button>
        <button
          className={isFocused ? 'active' : ''}
          onClick={onToggleFocus}
          title={isFocused ? 'Exit Focus (Esc)' : 'Focus Board'}
        >
          {isFocused ? 'Grid' : 'Focus'}
        </button>
      </div>

      {/* Bottom-left: Player Name & Color */}
      <div className="tile-badge">
        <span className="color-dot" style={{ background: color }} />
        <span>{label}</span>
      </div>

      {/* Bottom-right: Per-Player VP Overlay */}
      <div className="tile-vp">
        <button onClick={() => onAdjustVp(-1)} aria-label="Decrease VP">
          −
        </button>
        <span className="vp-value">{vp}</span>
        <span className="vp-label">VP</span>
        <button onClick={() => onAdjustVp(1)} aria-label="Increase VP">
          +
        </button>
      </div>
    </div>
  );
}