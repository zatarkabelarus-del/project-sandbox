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
            const shape = layer.shape || 'rounded_rect';
            const hasPointer = Boolean(layer.pointerStyle && layer.pointerStyle !== 'none');
            const targetRelX =
              typeof layer.pointerX === 'number'
                ? layer.pointerX - layer.x
                : layer.x < canvasW / 2
                  ? w + 85
                  : -85;
            const targetRelY =
              typeof layer.pointerY === 'number' ? layer.pointerY - layer.y : Math.round(h * 1.35);
            const textLines = layer.text.split('\n').filter((ln) => ln.trim().length > 0);
            const firstLine = textLines.at(0) || layer.text;
            const restLines = textLines.slice(1).join('\n');
            const accentHex =
              layer.borderColor && layer.borderColor !== 'transparent' ? layer.borderColor : '#1d4ed8';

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
                {shape === 'stepped_lines' ? (
                  <>
                    {(textLines.length > 0 ? textLines : [layer.text]).map((ln, lIdx) => {
                      const rowH = Math.round(layer.fontSize * 1.48);
                      const rowW = Math.max(96, Math.min(w + 40, Math.round(ln.length * layer.fontSize * 0.62 + 34)));
                      return (
                        <Group key={lIdx} y={lIdx * (rowH - 2)}>
                          <Rect
                            width={rowW}
                            height={rowH}
                            fill={layer.bgColor}
                            opacity={layer.opacity ?? 0.96}
                            cornerRadius={[0, 12, 12, lIdx === textLines.length - 1 ? 12 : 0]}
                            stroke={isSelected ? '#f59e0b' : 'transparent'}
                            strokeWidth={isSelected ? 2 : 0}
                          />
                          <Text
                            text={ln}
                            x={14}
                            width={rowW - 24}
                            height={rowH}
                            fill={layer.textColor}
                            fontFamily={layer.fontFamily || 'Montserrat'}
                            fontSize={layer.fontSize}
                            fontStyle="bold"
                            verticalAlign="middle"
                          />
                        </Group>
                      );
                    })}
                  </>
                ) : shape === 'underline_leader_dot' ? (
                  <>
                    <Rect width={w} height={h} fill="rgba(255,255,255,0.01)" stroke={isSelected ? '#f59e0b' : 'transparent'} strokeWidth={isSelected ? 2 : 0} />
                    <Text
                      text={layer.text}
                      x={4}
                      width={w - 8}
                      height={h - 6}
                      fill={layer.textColor === '#FFFFFF' ? '#0f172a' : layer.textColor}
                      fontFamily={layer.fontFamily || 'Inter'}
                      fontSize={layer.fontSize}
                      fontStyle="bold"
                      align="center"
                      verticalAlign="middle"
                    />
                    <Line points={[0, h - 2, w, h - 2]} stroke={accentHex} strokeWidth={2.5} />
                  </>
                ) : shape === 'split_banner' ? (
                  <>
                    <Rect width={w} height={h} fill={layer.bgColor} opacity={layer.opacity ?? 0.97} cornerRadius={14} stroke={isSelected ? '#f59e0b' : accentHex} strokeWidth={isSelected ? 3 : 1.5} />
                    <Line points={[14, Math.round(h * 0.5), w - 14, Math.round(h * 0.5)]} stroke="rgba(255,255,255,0.45)" strokeWidth={1.5} />
                    <Circle x={26} y={Math.round(h * 0.75)} radius={9} stroke={layer.textColor} strokeWidth={2} />
                    <Text text={firstLine} x={14} y={4} width={w - 28} height={Math.round(h * 0.46)} fill={layer.textColor} fontFamily={layer.fontFamily || 'Montserrat'} fontSize={layer.fontSize} fontStyle="bold" align="center" verticalAlign="middle" />
                    <Text text={restLines || 'Original Quality'} x={38} y={Math.round(h * 0.52)} width={w - 50} height={Math.round(h * 0.44)} fill={layer.textColor} fontFamily={layer.fontFamily || 'Montserrat'} fontSize={Math.max(14, Math.round(layer.fontSize * 0.85))} fontStyle="bold" align="center" verticalAlign="middle" />
                  </>
                ) : shape === 'kpi_metric_hero' ? (

                  <>
                    <Rect width={w} height={h + 18} fill="rgba(255,255,255,0.01)" stroke={isSelected ? '#f59e0b' : 'transparent'} strokeWidth={isSelected ? 2 : 0} />
                    <Text text={firstLine} x={0} y={0} width={w} height={Math.round(layer.fontSize * 1.15)} fill={layer.textColor === '#FFFFFF' ? '#0f172a' : layer.textColor} fontFamily={layer.fontFamily || 'Montserrat'} fontSize={Math.max(34, layer.fontSize)} fontStyle="bold" align="right" />
                    {restLines && (
                      <Text text={restLines} x={0} y={Math.round(layer.fontSize * 1.12)} width={w} height={44} fill={layer.textColor === '#FFFFFF' ? '#1e293b' : layer.textColor} fontFamily="Inter" fontSize={Math.max(15, Math.round(layer.fontSize * 0.42))} fontStyle="normal" lineHeight={1.15} align="right" />
                    )}
                  </>
                ) : shape === 'circle_icon_spec' ? (
                  <>
                    <Rect width={w + 16} height={h + 6} fill="rgba(255,255,255,0.01)" stroke={isSelected ? '#f59e0b' : 'transparent'} strokeWidth={isSelected ? 2 : 0} />
                    <Circle x={24} y={Math.round((h + 6) / 2)} radius={20} stroke={accentHex} strokeWidth={2.5} fill="rgba(255,255,255,0.14)" />
                    <Circle x={24} y={Math.round((h + 6) / 2)} radius={6} fill={accentHex} />
                    <Text text={layer.text} x={52} y={2} width={Math.max(80, w - 40)} height={h + 2} fill={layer.textColor === '#FFFFFF' ? '#0f172a' : layer.textColor} fontFamily={layer.fontFamily || 'Inter'} fontSize={layer.fontSize} fontStyle="bold" lineHeight={1.18} align="left" verticalAlign="middle" />
                  </>
                ) : shape === 'clean_icon_heading' ? (
                  <>
                    <Rect width={w} height={h} fill="rgba(255,255,255,0.01)" stroke={isSelected ? '#f59e0b' : 'transparent'} strokeWidth={isSelected ? 2 : 0} />
                    {layer.leadingIcon && <Circle x={22} y={Math.round(h / 2)} radius={14} stroke={accentHex} strokeWidth={2.5} />}
                    <Text text={layer.text} x={layer.leadingIcon ? 42 : 4} width={layer.leadingIcon ? Math.max(60, w - 46) : w - 8} height={h} fill={layer.textColor === '#FFFFFF' ? '#0f172a' : layer.textColor} fontFamily={layer.fontFamily || 'Montserrat'} fontSize={layer.fontSize} fontStyle="bold" align={layer.leadingIcon ? 'left' : 'center'} verticalAlign="middle" />
                  </>
                ) : (
                  <>
                    {isPolyShape ? (
                      <Line points={polyPoints} closed fill={shape === 'floating_accent_chip' ? '#ffffff' : layer.bgColor} opacity={layer.opacity ?? 0.96} stroke={isSelected ? '#f59e0b' : layer.borderColor} strokeWidth={isSelected ? 3 : layer.borderWidth || 0} />
                    ) : (
                      <Rect width={w} height={h} fill={shape === 'floating_accent_chip' ? '#ffffff' : layer.bgColor} opacity={layer.opacity ?? 0.96} cornerRadius={shape === 'pill' ? Math.round(h / 2) : layer.borderRadius} stroke={isSelected ? '#f59e0b' : layer.borderColor} strokeWidth={isSelected ? 3 : layer.borderWidth || 0} />
                    )}
                    {layer.accentStripe && <Rect x={0} y={0} width={7} height={h} fill={accentHex} />}
                    {layer.headerBand && <Rect x={0} y={0} width={w} height={8} fill={accentHex} />}
                    <Text text={layer.text} x={layer.accentStripe ? 12 : 0} width={layer.accentStripe ? Math.max(40, w - 16) : w} height={h} fill={shape === 'floating_accent_chip' ? '#0f172a' : layer.textColor} fontFamily={layer.fontFamily || 'Inter'} fontSize={layer.fontSize} fontStyle={layer.fontStyle || 'bold'} lineHeight={layer.lineHeight || 1.15} wrap="word" align="center" verticalAlign="middle" padding={12} />
                  </>
                )}
                {hasPointer && (
                  <>
                    <Line
                      points={
                        layer.pointerStyle === 'elbow_45_dot'
                          ? [targetRelX > w / 2 ? w : 0, shape === 'underline_leader_dot' ? h - 2 : Math.round(h / 2), Math.round((targetRelX > w / 2 ? w : 0) + (targetRelX - (targetRelX > w / 2 ? w : 0)) * 0.45), targetRelY, targetRelX, targetRelY]
                          : [targetRelX > w / 2 ? w : 0, shape === 'underline_leader_dot' ? h - 2 : Math.round(h / 2), targetRelX, targetRelY]
                      }
                      stroke={accentHex}
                      strokeWidth={2.5}
                    />
                    <Circle x={targetRelX} y={targetRelY} radius={7} fill={accentHex} />
                    <Circle x={targetRelX} y={targetRelY} radius={3} fill="#ffffff" />
                  </>
                )}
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
