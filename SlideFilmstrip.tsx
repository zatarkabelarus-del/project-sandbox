import React, { useEffect, useState } from 'react';
import { Stage, Layer, Rect, Text, Group, Line, Circle, Image as KonvaImage } from 'react-konva';
import { BrandLogoConfig, CanvasLayerItem, LayoutSchema } from '../../types/schema';
import { NineSlicePlate, StudioVectorIcon } from './NineSlicePlate';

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
          .map((layer) => (
            <DesignerPlateNode
              key={layer.id}
              layer={layer}
              canvasW={canvasW}
              canvasH={canvasH}
              isSelected={interactive && layer.id === selectedLayerId}
              interactive={interactive}
              onSelect={() => onSelectLayer?.(layer.id)}
              onDragEnd={(x, y) => onDragLayer?.(layer.id, x, y)}
            />
          ))}
      </Layer>
    </>
  );
};
interface DesignerPlateNodeProps {
  layer: CanvasLayerItem;
  canvasW: number;
  canvasH: number;
  isSelected: boolean;
  interactive: boolean;
  onSelect: () => void;
  onDragEnd: (x: number, y: number) => void;
}

const DesignerPlateNode: React.FC<DesignerPlateNodeProps> = ({
  layer,
  isSelected,
  interactive,
  onSelect,
  onDragEnd,
}) => {
  const customSprite = useLoadedImage(layer.customPlateUrl || '');
  const w = layer.width;
  const h = layer.height;
  const shape = layer.shape || 'studio_card';
  const accentHex =
    layer.borderColor && layer.borderColor !== 'transparent' ? layer.borderColor : '#2563eb';
  const isCallout = shape === 'callout_shelf' || (layer.pointerStyle && layer.pointerStyle !== 'none');
  const mirror = Boolean(layer.mirrorPointer);

  const shelfY = h - 2;
  const startX = mirror ? 0 : w;
  const defaultTargetX = mirror ? -95 : w + 95;
  const targetRelX =
    typeof layer.pointerX === 'number' ? layer.pointerX - layer.x : defaultTargetX;
  const targetRelY =
    typeof layer.pointerY === 'number' ? layer.pointerY - layer.y : Math.round(h * 1.35);
  const elbowX = startX + (mirror ? -28 : 28);

  const hasIcon = Boolean(layer.iconName || layer.leadingIcon);
  const iconRadius = Math.max(12, Math.round(h * 0.24));
  const iconCx = 18 + iconRadius;
  const textLeftPad = hasIcon ? iconCx + iconRadius + 10 : layer.accentStripe ? 16 : 14;

  return (
    <Group
      x={layer.x}
      y={layer.y}
      draggable={interactive}
      onClick={interactive ? onSelect : undefined}
      onTap={interactive ? onSelect : undefined}
      onDragEnd={
        interactive
          ? (e) => onDragEnd(Math.round(e.target.x()), Math.round(e.target.y()))
          : undefined
      }
    >
      {isCallout ? (
        <>
          <Rect
            width={w}
            height={h}
            fill="rgba(255,255,255,0.01)"
            stroke={isSelected ? '#f59e0b' : 'transparent'}
            strokeWidth={isSelected ? 2 : 0}
          />
          <Text
            text={layer.text}
            x={4}
            width={w - 8}
            height={h - 6}
            fill={layer.textColor === '#FFFFFF' ? '#0f172a' : layer.textColor}
            fontFamily={layer.fontFamily || 'Inter'}
            fontSize={layer.fontSize}
            fontStyle="bold"
            align={mirror ? 'right' : 'left'}
            verticalAlign="middle"
          />
          <Line points={[0, shelfY, w, shelfY]} stroke={accentHex} strokeWidth={2.5} />
          <Line
            points={[startX, shelfY, elbowX, targetRelY, targetRelX, targetRelY]}
            stroke={accentHex}
            strokeWidth={2.5}
            lineJoin="round"
          />
          <Circle x={targetRelX} y={targetRelY} radius={7} fill={accentHex} />
          <Circle x={targetRelX} y={targetRelY} radius={3} fill="#ffffff" />
        </>
      ) : customSprite ? (
        <>
          <NineSlicePlate image={customSprite} width={w} height={h} slices={layer.nineSlice} />
          {isSelected && (
            <Rect width={w} height={h} stroke="#f59e0b" strokeWidth={2.5} cornerRadius={8} />
          )}
          <Text
            text={layer.text}
            x={14}
            width={Math.max(40, w - 28)}
            height={h}
            fill={layer.textColor}
            fontFamily={layer.fontFamily || 'Inter'}
            fontSize={layer.fontSize}
            fontStyle={layer.fontStyle || 'bold'}
            lineHeight={layer.lineHeight || 1.16}
            wrap="word"
            align="center"
            verticalAlign="middle"
          />
        </>
      ) : (
        <>
          <Rect
            width={w}
            height={h}
            cornerRadius={shape === 'studio_pill' ? Math.round(h / 2) : layer.borderRadius}
            fillLinearGradientStartPoint={{ x: 0, y: 0 }}
            fillLinearGradientEndPoint={{ x: w, y: h }}
            fillLinearGradientColorStops={[
              0,
              shape === 'studio_chip' ? '#ffffff' : layer.bgColor,
              1,
              shape === 'studio_chip'
                ? '#f1f5f9'
                : layer.gradientEndColor || layer.bgColor,
            ]}
            opacity={layer.opacity ?? 0.96}
            shadowColor="rgba(15, 23, 42, 0.24)"
            shadowBlur={18}
            shadowOffsetY={6}
            stroke={isSelected ? '#f59e0b' : layer.borderColor}
            strokeWidth={isSelected ? 3 : layer.borderWidth || 1}
          />
          {layer.glassHighlight !== false && (
            <Rect
              x={1}
              y={1}
              width={Math.max(4, w - 2)}
              height={Math.max(6, Math.round(h * 0.46))}
              cornerRadius={shape === 'studio_pill' ? Math.round(h / 2) : layer.borderRadius}
              fill="rgba(255, 255, 255, 0.14)"
              listening={false}
            />
          )}
          {layer.accentStripe && (
            <Rect x={0} y={0} width={7} height={h} cornerRadius={4} fill={accentHex} />
          )}
          {layer.headerBand && (
            <Rect
              x={0}
              y={0}
              width={w}
              height={8}
              cornerRadius={[layer.borderRadius, layer.borderRadius, 0, 0]}
              fill={accentHex}
            />
          )}
          {hasIcon && (
            <StudioVectorIcon
              iconName={layer.iconName || 'check'}
              cx={iconCx}
              cy={Math.round(h / 2)}
              radius={iconRadius}
              accentHex={accentHex}
            />
          )}
          <Text
            text={layer.text}
            x={textLeftPad}
            width={Math.max(40, w - textLeftPad - 14)}
            height={h}
            fill={shape === 'studio_chip' ? '#0f172a' : layer.textColor}
            fontFamily={layer.fontFamily || 'Inter'}
            fontSize={layer.fontSize}
            fontStyle={layer.fontStyle || 'bold'}
            lineHeight={layer.lineHeight || 1.16}
            wrap="word"
            align={hasIcon ? 'left' : 'center'}
            verticalAlign="middle"
          />
        </>
      )}
    </Group>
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
