import React, { useMemo } from 'react';
import { Group, Image as KonvaImage, Circle, Path } from 'react-konva';

export interface NineSliceInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface NineSlicePlateProps {
  image: HTMLImageElement;
  width: number;
  height: number;
  slices?: NineSliceInsets;
}

export const NineSlicePlate: React.FC<NineSlicePlateProps> = ({
  image,
  width,
  height,
  slices = { left: 24, right: 24, top: 24, bottom: 24 },
}) => {
  const cells = useMemo(() => {
    const sw = image.naturalWidth || image.width || 120;
    const sh = image.naturalHeight || image.height || 60;
    const l = Math.max(4, Math.min(Math.floor(sw / 3), slices.left));
    const r = Math.max(4, Math.min(Math.floor(sw / 3), slices.right));
    const t = Math.max(4, Math.min(Math.floor(sh / 3), slices.top));
    const b = Math.max(4, Math.min(Math.floor(sh / 3), slices.bottom));

    const sx = [0, l, sw - r, sw];
    const sy = [0, t, sh - b, sh];
    const dx = [0, l, Math.max(l, width - r), width];
    const dy = [0, t, Math.max(t, height - b), height];

    const list: Array<{
      key: string;
      crop: { x: number; y: number; width: number; height: number };
      x: number;
      y: number;
      w: number;
      h: number;
    }> = [];

    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        const cw = sx[col + 1] - sx[col];
        const ch = sy[row + 1] - sy[row];
        const dw = dx[col + 1] - dx[col];
        const dh = dy[row + 1] - dy[row];
        if (cw > 0 && ch > 0 && dw > 0 && dh > 0) {
          list.push({
            key: `${row}-${col}`,
            crop: { x: sx[col], y: sy[row], width: cw, height: ch },
            x: dx[col],
            y: dy[row],
            w: dw,
            h: dh,
          });
        }
      }
    }
    return list;
  },);

  return (
    <Group listening={false}>
      {cells.map((cell) => (
        <KonvaImage
          key={cell.key}
          image={image}
          crop={cell.crop}
          x={cell.x}
          y={cell.y}
          width={cell.w}
          height={cell.h}
        />
      ))}
    </Group>
  );
};

interface StudioVectorIconProps {
  iconName: string;
  cx: number;
  cy: number;
  radius: number;
  accentHex: string;
}

export const StudioVectorIcon: React.FC<StudioVectorIconProps> = ({
  iconName,
  cx,
  cy,
  radius,
  accentHex,
}) => {
  const pathData =
    iconName === 'shield'
      ? 'M 0 -7 L 6 -5 L 6 1 C 6 5 3 8 0 9 C -3 8 -6 5 -6 1 L -6 -5 Z'
      : iconName === 'zap'
        ? 'M 1 -8 L -6 1 L 0 1 L -1 8 L 6 -1 L 0 -1 Z'
        : iconName === 'award' || iconName === 'star'
          ? 'M 0 -8 L 2.5 -2.5 L 8 -2 L 3.8 2 L 5 7.5 L 0 4.5 L -5 7.5 L -3.8 2 L -8 -2 L -2.5 -2.5 Z'
          : 'M -6 0 L -2 4 L 6 -4';

  return (
    <Group x={cx} y={cy} listening={false}>
      <Circle radius={radius} fill={accentHex} opacity={0.16} stroke={accentHex} strokeWidth={1.8} />
      <Path
        data={pathData}
        stroke={accentHex}
        fill={iconName === 'zap' ? accentHex : undefined}
        strokeWidth={2}
        lineCap="round"
        lineJoin="round"
      />
    </Group>
  );
};
