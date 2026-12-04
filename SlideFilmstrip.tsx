import React, { useEffect, useState } from 'react';
import { Stage, Layer, Rect, Text, Group, Line, Circle, Image as KonvaImage } from 'react-konva';
import { BrandLogoConfig, LayoutSchema } from '../../types/schema';

export const useLoadedImage = (url: string): HTMLImageElement | null => {
  const [image, setImage]= useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => setImage(img);
  }, [url]);
  return image;
};

export interface SlideCanvasContentProps {
  slide: LayoutSchema;
  canvasW: number;
  canvasH: number;
  productScalePct: number;
  brandLogo: BrandLogoConfig;
  selectedLayerId?: string | null;
  interactive?: boolean;
  onSelectLayer?: (id: string) => void;
  onDragLayer?: (id: string, x: number, y: number) => void;
}

export const SlideCanvasContent: React.FC<SlideCanvasContentProps> = ({
  slide,
  canvasW,
  canvasH,
  productScalePct,
  brandLogo,
  selectedLayerId = null,
  interactive = false,
  onSelectLayer,
  onDragLayer,
}) => {
  const bgImage = useLoadedImage(slide.backgroundUrl);
  const cutoutImage = useLoadedImage(slide.productCutoutUrl || '');
  const logoImage = useLoadedImage(brandLogo.url);

  const logoPad = 28;
  const logoNatW = logoImage?.naturalWidth || logoImage?.width || brandLogo.sizePx;
  const logoNatH = logoImage?.naturalHeight || logoImage?.height || brandLogo.sizePx;
  const logoFit = brandLogo.sizePx / Math.max(1, Math.max(logoNatW, logoNatH));
  const logoW = Math.max(20, Math.round(logoNatW * logoFit));
  const logoH = Math.max(20, Math.round(logoNatH * logoFit));
  const logoX = brandLogo.position.endsWith('right') ? canvasW - logoW - logoPad : logoPad;
  const logoY = brandLogo.position.startsWith('bottom') ? canvasH - logoH - logoPad : logoPad;

  const safeRatio = Math.max(0.35, Math.min(0.95, productScalePct / 100));
  const maxBoxW = canvasW * safeRatio;
  const maxBoxH = canvasH * safeRatio;
  const natW = cutoutImage?.naturalWidth || cutoutImage?.width || maxBoxW;
  const natH = cutoutImage?.naturalHeight || cutoutImage?.height || maxBoxH;
  const fitScale = Math.min(maxBoxW / Math.max(1, natW), maxBoxH / Math.max(1, natH));
  const fittedW = Math.round(natW * fitScale);
  const fittedH = Math.round(natH * fitScale);
  const fittedX = Math.round((canvasW - fittedW) / 2);
  const fittedY = Math.round(canvasH * 0.48 - fittedH / 2);

  return (
    <>
      <Layer>
        <Rect x={0} y={0} width={canvasW} height={canvasH} fill="#f8fafc" />
        {bgImage &&
          (() => {
            const bw = bgImage.naturalWidth || bgImage.width || canvasW;
            const bh = bgImage.naturalHeight || bgImage.height || canvasH;
            const coverScale = Math.max(canvasW / Math.max(1, bw), canvasH / Math.max(1, bh));
            const drawW = Math.round(bw * coverScale);
            const drawH = Math.round(bh * coverScale);
            const drawX = Math.round((canvasW - drawW) / 2);
            const drawY = Math.round((canvasH - drawH) / 2);
            return <KonvaImage image={bgImage} x={drawX} y={drawY} width={drawW} height={drawH} />;
          })()}
        {cutoutImage && (
          <KonvaImage
            image={cutoutImage}
            x={fittedX}
            y={fittedY}
            width={fittedW}
            height={fittedH}
            shadowColor="rgba(15, 23, 42, 0.28)"
            shadowBlur={24}
            shadowOffsetY={10}
            draggable={interactive}
          />
        )}
        {logoImage && (
          <KonvaImage
            image={logoImage}
            x={logoX}
            y={logoY}
            width={logoW}
            height={logoH}
            opacity={brandLogo.opacity}
            draggable={interactive}
          />
        )}
      </Layer>
      <Layer>
        {slide.layers
          .filter((layer) => layer.visible !== false && (layer.text || '').trim().length > 0)
          .map((layer) => {
            const isSelected = interactive && layer.id === selectedLayerId;
            const w = layer.width;
            const h = layer.height;
            const c = Math.max(6, Math.min(layer.cutAngle ?? 16, Math.floor(w / 3), Math.floor(h / 2)));
            const isPolyShape =
              layer.shape === 'angled_trapezoid' ||
              layer.shape === 'parallelogram' ||
              layer.shape === 'chamfered_rect';
            const polyPoints =
              layer.shape === 'angled_trapezoid'
                ? [0, 0, w, 0, w - c, h, 0, h]
                : layer.shape === 'parallelogram'
                  ? [c, 0, w, 0, w - c, h, 0, h]
                  : [c, 0, w - c, 0, w, c, w, h - c, w - c, h, c, h, 0, h - c, 0, c];
            const hasPointer = Boolean(layer.pointerStyle && layer.pointerStyle !== 'none');
            const targetRelX = layer.x < canvasW / 2 ? w + 75 : -75;
            const targetRelY = Math.round(h * 0.65);

            return (
              <Group
                key={layer.id}
                x={layer.x}
                y={layer.y}
                draggable={interactive}
                onClick={interactive ? () => onSelectLayer?.(layer.id) : undefined}
                onTap={interactive ? () => onSelectLayer?.(layer.id) : undefined}
                onDragEnd={
                  interactive
                    ? (e) => onDragLayer?.(layer.id, Math.round(e.target.x()), Math.round(e.target.y()))
                    : undefined
                }
              >
                {isPolyShape ? (
                  <Line
                    points={polyPoints}
                    closed
                    fill={layer.bgColor}
                    opacity={layer.opacity ?? 0.95}
                    stroke={isSelected ? '#f59e0b' : layer.borderColor}
                    strokeWidth={isSelected ? 3 : layer.borderWidth || 0}
                    shadowColor="rgba(15, 23, 42, 0.20)"
                    shadowBlur={layer.shadowBlur ?? 20}
                    shadowOffsetY={6}
                  />
                ) : (
                  <Rect
                    width={w}
                    height={h}
                    fill={layer.bgColor}
                    opacity={layer.opacity ?? 0.95}
                    cornerRadius={layer.shape === 'pill' ? Math.round(h / 2) : layer.borderRadius}
                    stroke={isSelected ? '#f59e0b' : layer.borderColor}
                    strokeWidth={isSelected ? 3 : layer.borderWidth || 0}
                    shadowColor="rgba(15, 23, 42, 0.20)"
                    shadowBlur={layer.shadowBlur ?? 20}
                    shadowOffsetY={6}
                  />
                )}
                {layer.accentStripe && <Rect x={0} y={0} width={6} height={h} fill={layer.borderColor || '#2563eb'} />}
                {layer.headerBand && <Rect x={0} y={0} width={w} height={10} fill={layer.borderColor || '#2563eb'} />}
                {layer.leadingIcon && (
                  <Circle x={20} y={Math.round(h / 2)} radius={8} fill={layer.borderColor || '#2563eb'} />
                )}
                {hasPointer && (
                  <>
                    <Line
                      points={
                        layer.pointerStyle === 'elbow_45_dot'
                          ? [layer.x < canvasW / 2 ? w : 0, Math.round(h / 2), Math.round(targetRelX * 0.55), targetRelY, targetRelX, targetRelY]
                          : [layer.x < canvasW / 2 ? w : 0, Math.round(h / 2), targetRelX, targetRelY]
                      }
                      stroke={layer.borderColor || '#2563eb'}
                      strokeWidth={2.5}
                    />
                    <Circle x={targetRelX} y={targetRelY} radius={6} fill={layer.borderColor || '#2563eb'} />
                    <Circle x={targetRelX} y={targetRelY} radius={2.5} fill="#ffffff" />
                  </>
                )}
                <Text
                  text={layer.text}
                  x={layer.leadingIcon ? 24 : 0}
                  width={layer.leadingIcon ? Math.max(40, w - 24) : w}
                  height={h}
                  fill={layer.textColor}
                  fontFamily={layer.fontFamily || 'Inter'}
                  fontSize={layer.fontSize}
                  fontStyle={layer.fontStyle || 'bold'}
                  lineHeight={layer.lineHeight || 1.15}
                  wrap="word"
                  align="center"
                  verticalAlign="middle"
                  padding={12}
                />
              </Group>
            );
          })}
      </Layer>
    </>
  );
};
export interface SlideFilmstripCardProps {
  slide: LayoutSchema;
  isActive: boolean;
  cleanFirstSlide: boolean;
  canvasW: number;
  canvasH: number;
  productScalePct: number;
  brandLogo: BrandLogoConfig;
  onClick: () => void;
}

export const SlideFilmstripCard: React.FC<SlideFilmstripCardProps> = ({
  slide,
  isActive,
  cleanFirstSlide,
  canvasW,
  canvasH,
  productScalePct,
  brandLogo,
  onClick,
}) => {
  const thumbScale = Math.min(92 / Math.max(1, canvasW), 92 / Math.max(1, canvasH));
  const thumbW = Math.max(48, Math.round(canvasW * thumbScale));
  const thumbH = Math.max(48, Math.round(canvasH * thumbScale));
  const revealTag =
    cleanFirstSlide && slide.slideIndex === 1
      ? '--reveal1'
      : cleanFirstSlide && slide.slideIndex === 2
        ? '--reveal2'
        : '';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group shrink-0 flex flex-col items-center p-1.5 rounded-xl border transition cursor-pointer ${
        isActive
          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
          : 'bg-white text-slate-700 border-slate-300 hover:border-blue-500 hover:bg-slate-50'
      }`}
    >
      <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
        <Stage width={thumbW} height={thumbH} scaleX={thumbScale} scaleY={thumbScale} listening={false}>
          <SlideCanvasContent
            slide={slide}
            canvasW={canvasW}
            canvasH={canvasH}
            productScalePct={productScalePct}
            brandLogo={brandLogo}
            interactive={false}
          />
        </Stage>
        {revealTag && (
          <span className="absolute bottom-1 right-1 px-1 py-0.5 text-[9px] font-mono font-bold rounded bg-slate-900/80 text-white">
            {revealTag}
          </span>
        )}
      </div>
      <span className="mt-1.5 text-[11px] font-bold leading-tight">Слайд {slide.slideIndex}</span>
      <span
        className={`text-[10px] max-w-[96px] truncate leading-tight ${
          isActive ? 'text-slate-300' : 'text-slate-500'
        }`}
        title={slide.slideRole}
      >
        {slide.slideRole}
      </span>
    </button>
  );
};
