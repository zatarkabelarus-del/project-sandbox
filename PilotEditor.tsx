import React, { useEffect, useRef, useState } from 'react';
import { Stage } from 'react-konva';
import Konva from 'konva';
import { SlideCanvasContent, SlideFilmstripCard, useLoadedImage } from './SlideFilmstrip';
import { PlateCatalogCard } from './PlateCatalogCard';
import { CheckCircle, Download, Plus, Trash2, Layers, Sparkles, Send, Image as ImageIcon, Scissors, Upload, Wand2, BookmarkPlus } from 'lucide-react';
import { AIImageModelItem, BrandLogoConfig, CanvasAspectPreset, CanvasLayerItem, CarouselSlideRecipe, ImageOutputFormat, LayoutSchema, PlateLibraryItem, PresentationStyle, ProductItem, SavedPlateStyleItem, SlidePresetItem, UserAssetItem, UserPlatePresetItem } from '../../types/schema';
import { useTranslation } from '../../i18n/LanguageContext';
import { apiClient } from '../../api/client';

interface PilotEditorProps {
  product: ProductItem;
  defaultFormat?: ImageOutputFormat;
  defaultQuality?: number;
  onApprovePilot: (productId: string, updatedProduct: ProductItem) => void;
}

const FORMAT_MIME_MAP: Record<ImageOutputFormat, { mime: string; ext: string }> = {
  webp: { mime: 'image/webp', ext: 'webp' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  avif: { mime: 'image/avif', ext: 'avif' },
  png: { mime: 'image/png', ext: 'png' },
};

const CANVAS_PRESETS: Record<Exclude<CanvasAspectPreset, 'custom'>, { label: string; w: number; h: number }> = {
  '1:1': { label: '1:1 (1080×1080)', w: 1080, h: 1080 },
  '3:4': { label: '3:4 (1080×1440)', w: 1080, h: 1440 },
  '9:16': { label: '9:16 (1080×1920)', w: 1080, h: 1920 },
  '16:9': { label: '16:9 (1920×1080)', w: 1920, h: 1080 },
};

const FONT_FAMILIES = ['Inter', 'Montserrat', 'Roboto', 'Oswald', 'Playfair Display'];

export const PilotEditor: React.FC<PilotEditorProps> = ({

  product,
  defaultFormat = 'webp',
  defaultQuality = 90,
  onApprovePilot,
}) => {
  const { t, lang } = useTranslation();
  const stageRef = useRef<Konva.Stage | null>(null);

  const initialSlides =
    product.slides.length > 0
      ? product.slides
      : [
          {
            slideIndex: 1,
            slideRole: 'Главный оффер',
            backgroundUrl: product.generatedPreviewUrl || product.originalImageUrl,
            productCutoutUrl: '',
            productBBox: { x: 250, y: 240, width: 300, height: 340 },
            layers: [],
          },
        ];

  const [slides, setSlides] = useState(initialSlides);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    initialSlides.at(0)?.layers.at(0)?.id || null
  );
  const [exportFormat, setExportFormat] = useState<ImageOutputFormat>(defaultFormat);
  const [exportQuality, setExportQuality] = useState<number>(defaultQuality);
  const [backendTaskId, setBackendTaskId] = useState<number | null>(null);
  const [backendProductId, setBackendProductId] = useState<number>(1);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState<string>('');
  const [productScalePct, setProductScalePct] = useState<number>(48);
  const [customProductTitle, setCustomProductTitle] = useState<string>(product.name);
  const [customSku, setCustomSku] = useState<string>(product.sku === 'SKU-001' ? '' : product.sku);
  const [customShortDesc, setCustomShortDesc] = useState<string>('');
  const [customFullDesc, setCustomFullDesc] = useState<string>('');
  const [customBackgroundPrompt, setCustomBackgroundPrompt] = useState<string>('');
  const [showContextFields, setShowContextFields] = useState<boolean>(true);
  const [lockBackgrounds, setLockBackgrounds] = useState(true);
  const [lockPlateStyle, setLockPlateStyle] = useState(true);
  const [myBackgrounds, setMyBackgrounds] = useState<UserAssetItem[]>([]);
  const [modelsCatalog, setModelsCatalog] = useState<AIImageModelItem[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('gemini-nano-banana-2.1');
  const [presentationStyle, setPresentationStyle] = useState<PresentationStyle>('marketplace_bold');
  const [slidesCount, setSlidesCount] = useState<number>(1);
  const [avoidTitleDuplication, setAvoidTitleDuplication] = useState<boolean>(false);
  const [cleanFirstSlide, setCleanFirstSlide] = useState<boolean>(false);
  const [myPlates, setMyPlates] = useState<SavedPlateStyleItem[]>([]);
  const [userPlatePresets, setUserPlatePresets] = useState<UserPlatePresetItem[]>([]);
  const [newPresetName, setNewPresetName] = useState<string>('');
  const [platesCatalog, setPlatesCatalog] = useState<PlateLibraryItem[]>([]);
  const [slidePresets, setSlidePresets] = useState<SlidePresetItem[]>([]);
  const [selectedPlateIds, setSelectedPlateIds] = useState<string[]>([]);
  const [libraryTab, setLibraryTab] = useState<'none' | 'backgrounds' | 'plates'>('none');
  const [aspectPreset, setAspectPreset] = useState<CanvasAspectPreset>('1:1');
  const [canvasW, setCanvasW] = useState<number>(1080);
  const [canvasH, setCanvasH] = useState<number>(1080);
  const [brandLogo, setBrandLogo] = useState<BrandLogoConfig>({
    url: '',
    position: 'top-right',
    sizePx: 110,
    opacity: 0.92,
  });
  const [localProductImage, setLocalProductImage] = useState<string>(product.originalImageUrl);
  const productFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const customPlateFileInputRef = useRef<HTMLInputElement | null>(null);
  const refreshSavedLibraries = async () => {
    try {
      const [bgRes, plRes, libRes, userPrRes] = await Promise.all([
        apiClient.getMyBackgrounds(),
        apiClient.getMyPlates(),
        apiClient.getPlatesLibrary(),
        apiClient.getUserPlatePresets(),
      ]);
      setMyBackgrounds(bgRes.items || []);
      setMyPlates(plRes.items || []);
      setUserPlatePresets(userPrRes.items || []);
      setPlatesCatalog((libRes.plates as unknown as PlateLibraryItem[]) || []);
      setSlidePresets((libRes.slide_presets as unknown as SlidePresetItem[]) || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('404')) {
        setStatusBanner('Внимание: сервер API не обновлён (HTTP 404). Перезапустите backend (uvicorn), чтобы загрузить 15 плашек и библиотеку фонов.');
      }
    }
  };

  const syncSlidesCountTabs = (nextCount: number, forceCleanFirst?: boolean) => {
    const safeCount = Math.min(8, Math.max(1, nextCount));
    const effectiveCleanFirst = forceCleanFirst !== undefined ? forceCleanFirst : cleanFirstSlide;
    setSlidesCount(safeCount);
    setSlides((prev) => {
      const baseFirst = prev.at(0) || {
        slideIndex: 1,
        slideRole: 'Главный оффер',
        backgroundUrl: localProductImage,
        pureBackgroundUrl: '',
        productCutoutUrl: '',
        productBBox: { x: 250, y: 240, width: 300, height: 340 },
        layers: [],
      };
      const defaultRoles = [
        'Главный оффер',
        'Ключевые выгоды',
        'Характеристики',
        'Сценарий применения',
        'Комплектация и надёжность',
        'Сравнение и ресурс',
        'Детали конструкции',
        'Гарантия и итог',
      ];
      const next: LayoutSchema[] = [];
      for (let i = 0; i < safeCount; i += 1) {
        const existing = prev.at(i);
        const inheritSlide1Bg = effectiveCleanFirst && i === 1;
        if (existing) {
          next.push({
            ...existing,
            slideIndex: i + 1,
            backgroundUrl: inheritSlide1Bg ? (baseFirst.pureBackgroundUrl || baseFirst.backgroundUrl) : existing.backgroundUrl,
            pureBackgroundUrl: inheritSlide1Bg ? (baseFirst.pureBackgroundUrl || baseFirst.backgroundUrl) : existing.pureBackgroundUrl,
            layers: effectiveCleanFirst && i === 0 ? [] : existing.layers,
          });
        } else {
          next.push({
            slideIndex: i + 1,
            slideRole: defaultRoles[i] || `Слайд ${i + 1}`,
            backgroundUrl: inheritSlide1Bg ? (baseFirst.pureBackgroundUrl || baseFirst.backgroundUrl) : '',
            pureBackgroundUrl: inheritSlide1Bg ? (baseFirst.pureBackgroundUrl || baseFirst.backgroundUrl) : '',
            productCutoutUrl: baseFirst.productCutoutUrl || localProductImage,
            productBBox: { ...baseFirst.productBBox },
            layers: [],
          });
        }
      }
      return next;
    });
    setActiveSlideIdx((cur) => Math.min(cur, safeCount - 1));
  };

  useEffect(() => {
    refreshSavedLibraries();
    apiClient
      .getModelsCatalog()
      .then((res) => {
        if (Array.isArray(res.models) && res.models.length > 0) {
          setModelsCatalog(res.models);
          setSelectedModel(res.default_model || res.models.at(0)!.id);
        }
      })
      .catch(() => {
        // Офлайн-фоллбэк
      });
  }, []);

  useEffect(() => {
    setExportFormat(defaultFormat);
  }, [defaultFormat]);

  useEffect(() => {
    setExportQuality(defaultQuality);
  }, [defaultQuality]);

  useEffect(() => {
    setLocalProductImage(product.originalImageUrl);
    setCustomProductTitle(product.name);
    setCustomSku(product.sku === 'SKU-001' ? '' : product.sku);
    setCustomShortDesc('');
    setCustomFullDesc('');
    setSlides(initialSlides);
    setActiveSlideIdx(0);
    setSelectedLayerId(initialSlides.at(0)?.layers.at(0)?.id || null);
    setStatusBanner(null);
    if (initialSlides.length < slidesCount) {
      syncSlidesCountTabs(slidesCount);
    }
  }, [product.id]);

  const handleUploadProductPhotoInPilot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      const rawName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const isTechnicalFilename = /^(img|dsc|photo|pic|image|screenshot|whatsapp|telegram|viber|cam|dcim|\d+[\s\d]*)$/i.test(rawName);
      const tmpImg = new window.Image();
      tmpImg.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(1, tmpImg.naturalWidth, tmpImg.naturalHeight));
        const targetW = Math.max(1, Math.round(tmpImg.naturalWidth * scale));
        const targetH = Math.max(1, Math.round(tmpImg.naturalHeight * scale));
        const cvs = document.createElement('canvas');
        cvs.width = targetW;
        cvs.height = targetH;
        const ctx = cvs.getContext('2d');
        ctx?.drawImage(tmpImg, 0, 0, targetW, targetH);
        const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
        const compactUrl = isPng ? cvs.toDataURL('image/png') : cvs.toDataURL('image/jpeg', 0.9);

        setLocalProductImage(compactUrl);
        setCustomProductTitle(isTechnicalFilename ? '' : rawName);
        setCustomSku('');
        setCustomShortDesc('');
        setCustomFullDesc('');
        setShowContextFields(true);
        setSlides((prev) =>
          prev.map((s) => ({
            ...s,
            backgroundUrl: '',
            productCutoutUrl: compactUrl,
            layers: [],
          }))
        );

        setIsLoading(true);
        setLoadingLabel('Автоматически вырезаем фон товара (CPU, 0 токенов)...');
        apiClient
          .removeProductBackground(compactUrl)
          .then((bgRes) => {
            setSlides((prev) =>
              prev.map((s) => ({
                ...s,
                backgroundUrl: '',
                productCutoutUrl: bgRes.cutout_data_url || compactUrl,
              }))
            );
            setStatusBanner(
              `Фото «${file.name}» загружено (${targetW}×${targetH}px), фон автоматически удалён (${bgRes.engine}, 0 токенов).`
            );
          })
          .catch(() => {
            setStatusBanner(
              `Фото «${file.name}» загружено (${targetW}×${targetH}px). При необходимости нажмите «Вырезать фон (CPU)».`
            );
          })
          .finally(() => {
            setIsLoading(false);
          });
      };
      tmpImg.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const currentSlide = slides.at(activeSlideIdx) || slides.at(0)!;
  const bgImage = useLoadedImage(currentSlide.backgroundUrl);
    const cutoutImage = useLoadedImage(currentSlide.productCutoutUrl || '');
  const logoImage = useLoadedImage(brandLogo.url);
  const selectedLayer = currentSlide.layers.find((l) => l.id === selectedLayerId) || null;

  const measureShrinkWrapLayer = (layer: CanvasLayerItem): Partial<CanvasLayerItem> => {
    const clean = (layer.text || '').trim();
    if (!clean) {
      return { visible: false };
    }
    const fontSize = layer.fontSize || 20;
    const maxW = Math.round(canvasW * 0.48);
    const padX = layer.leadingIcon ? 42 : 26;
    const padY = layer.headerBand ? 22 : 14;
    const approxCharW = fontSize * 0.56;
    const rawTextW = Math.ceil(clean.length * approxCharW) + padX * 2;
    const nextW = Math.max(130, Math.min(maxW, rawTextW));
    const charsPerLine = Math.max(8, Math.floor((nextW - padX * 2) / approxCharW));
    const linesCount = Math.max(1, Math.ceil(clean.length / charsPerLine));
    const nextH = Math.max(42, Math.round(linesCount * fontSize * (layer.lineHeight || 1.18) + padY * 2));
    return { visible: true, width: nextW, height: nextH };
  };

  const updateLayer = (layerId: string, patch: Partial<CanvasLayerItem>) => {
    setSlides((prev) =>
      prev.map((slide, idx) => {
        if (idx !== activeSlideIdx) return slide;
        return {
          ...slide,
          layers: slide.layers.map((layer) => {
            if (layer.id !== layerId) return layer;
            const merged = { ...layer, ...patch };
            if ('text' in patch || 'fontSize' in patch) {
              return { ...merged, ...measureShrinkWrapLayer(merged) };
            }
            return merged;
          }),
        };
      })
    );
  };

  const handleApplyPlatePresetOrSingle = async (
    plateIdsToApply: string[],
    presetId: string = '',
    templateLayers?: CanvasLayerItem[],
    appendMode: boolean = false
  ) => {
    if (cleanFirstSlide && activeSlideIdx === 0) {
      setStatusBanner('Слайд #1 в режиме чистого первого слайда (--reveal1) остаётся без плашек. Переключитесь на Слайд #2 (--reveal2) или выше.');
      return;
    }
    setSelectedPlateIds(plateIdsToApply);
    setIsLoading(true);
    setLoadingLabel(`Подбираем цветовую гармонию для Слайда #${currentSlide.slideIndex}...`);
    try {
      const res = await apiClient.harmonizePlates({
        background_url: currentSlide.pureBackgroundUrl || currentSlide.backgroundUrl,
        product_image_url: currentSlide.productCutoutUrl || localProductImage,
        plate_ids: plateIdsToApply,
        product_context: {
          title: customProductTitle.trim() || product.name,
          sku: customSku.trim() || product.sku,
          category: product.category,
          headline: customProductTitle.trim() || product.name,
          feature: customShortDesc.trim(),
        },
        lang,
      });

      const apiPlates = Array.isArray(res.plates) ? res.plates : [];
      const newLayers: CanvasLayerItem[] = plateIdsToApply.map((pid, idx) => {
        const raw = (apiPlates.at(idx) as Record<string, unknown>) || {};
        const catalogItem = platesCatalog.find((p) => p.id === pid);
        const st = (raw.style as Record<string, unknown>) || {};
        const geom = (st.geometry as Record<string, unknown>) || (catalogItem?.geometry as Record<string, unknown>) || {};
        const typo = (st.typography as Record<string, unknown>) || (catalogItem?.typography as Record<string, unknown>) || {};
        const anchor = (raw.safe_anchor_box as Record<string, number>) || {};
        const fallbackLabel =
          (lang === 'en' ? catalogItem?.name?.en : catalogItem?.name?.ru) ||
          customProductTitle.trim() ||
          'Преимущество товара';
        const textVal = String(raw.text || '').trim() || fallbackLabel;
        const baseLayer: CanvasLayerItem = {
          id: `elastic-${Date.now()}-${idx}`,
          type: idx === 0 ? 'title' : 'feature_box',
          text: textVal,
          x: Math.round((anchor.x ?? 0.06) * canvasW),
          y: Math.round((anchor.y ?? (0.06 + idx * 0.13)) * canvasH),
          width: 320,
          height: 58,
          bgColor: String(st.fill_hex || '#0f172a'),
          textColor: String(st.text_hex || '#ffffff'),
          borderColor: String(st.border_hex || '#2563eb'),
          borderWidth: Number(geom.border_width ?? 1),
          opacity: Number(st.fill_opacity ?? 0.95),
          fontSize: Math.max(16, Math.round(Number(typo.font_size || 22) * (canvasW / 1080))),
          fontFamily: String(typo.font_family || 'Inter'),
          borderRadius: Number(geom.border_radius ?? 16),
          plateId: pid,
          plateFamily: (String(raw.family || catalogItem?.family || 'pill_badge')) as CanvasLayerItem['plateFamily'],
          shape: String(geom.shape || 'studio_card'),
          pointerStyle: String(geom.pointer_style || 'none'),
          mirrorPointer: Boolean(geom.mirror_pointer),
          iconName: String(geom.icon_name || ''),
          gradientEndColor: String(st.gradient_end_hex || '#1e1b4b'),
          glassHighlight: Boolean(geom.glass_highlight),
          accentStripe: Boolean(geom.accent_stripe),
          headerBand: Boolean(geom.header_band),
          leadingIcon: Boolean(geom.icon_name || geom.leading_icon),
          visible: true,
        };
        return { ...baseLayer, ...measureShrinkWrapLayer(baseLayer) };
      });

      const finalLayers: CanvasLayerItem[] =
        Array.isArray(templateLayers) && templateLayers.length > 0
          ? templateLayers.map((tplL, idx) => {
              const harmMatch = newLayers.at(idx) || newLayers.at(0);
              const merged: CanvasLayerItem = {
                ...tplL,
                id: `elastic-${Date.now()}-${idx}`,
                bgColor: harmMatch?.bgColor || tplL.bgColor,
                textColor: harmMatch?.textColor || tplL.textColor,
                borderColor: harmMatch?.borderColor || tplL.borderColor,
              };
              return { ...merged, ...measureShrinkWrapLayer(merged) };
            })
          : newLayers;

      setSlides((prev) =>
        prev.map((s, idx) => {
          if (idx !== activeSlideIdx) return s;
          const existingLayers = appendMode ? s.layers : [];
          const offsetY = existingLayers.length * Math.round(canvasH * 0.13);
          const shiftedNew = finalLayers.map((nl) => ({
            ...nl,
            y: Math.min(canvasH - nl.height - 24, nl.y + offsetY),
          }));
          const mergedLayers = [...existingLayers, ...shiftedNew];
          return {
            ...s,
            presetId: presetId || s.presetId,
            selectedPlateIds: Array.from(new Set([...(appendMode ? s.selectedPlateIds || [] : []), ...plateIdsToApply])),
            layers: mergedLayers,
          };
        })
      );
      setSelectedLayerId(finalLayers.at(0)?.id || null);
      setStatusBanner(
        `Слайд #${currentSlide.slideIndex}: применена гармония «${res.harmony_id}» (${finalLayers.length} адаптивных плашек).`
      );
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Ошибка авто-гармонизации плашек');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddLayer = () => {
    const newLayer: CanvasLayerItem = {
      id: `layer-${Date.now()}`,
      type: 'feature_box',
      text: 'Новое преимущество товара',
      x: 60,
      y: 560,
      width: 340,
      height: 52,
      bgColor: '#0f172a',
      textColor: '#ffffff',
      fontSize: 18,
      borderRadius: 10,
    };

    setSlides((prev) =>
      prev.map((slide, idx) =>
        idx === activeSlideIdx ? { ...slide, layers: [...slide.layers, newLayer] } : slide
      )
    );
    setSelectedLayerId(newLayer.id);
  };

  const handleDeleteLayer = (layerId: string) => {
    setSlides((prev) =>
      prev.map((slide, idx) =>
        idx === activeSlideIdx
          ? { ...slide, layers: slide.layers.filter((l) => l.id !== layerId) }
          : slide
      )
    );
    if (selectedLayerId === layerId) {
      setSelectedLayerId(null);
    }
  };

  const handleExportSlide = () => {
    if (!stageRef.current) return;
    const spec = FORMAT_MIME_MAP[exportFormat] || FORMAT_MIME_MAP.webp;
    const q = Math.max(0.4, Math.min(1, exportQuality / 100));
    let dataUrl = stageRef.current.toDataURL({ mimeType: spec.mime, quality: q });
    let finalExt = spec.ext;
    if (exportFormat === 'avif' && !dataUrl.startsWith('data:image/avif')) {
      dataUrl = stageRef.current.toDataURL({ mimeType: 'image/webp', quality: q });
      finalExt = 'webp';
    }
    const link = document.createElement('a');
    link.download = `${product.sku}-slide-${currentSlide.slideIndex}.${finalExt}`;
    link.href = dataUrl;
    link.click();
  };

  const handleGeneratePilotAI = async () => {
    setIsLoading(true);
    setLoadingLabel('Распознаём товар на фото, генерируем сцену и инфографику...');
    setStatusBanner(null);
    try {
      const activeSourceImg = currentSlide?.productCutoutUrl || localProductImage || product.originalImageUrl;
      const normalizedImg = await toDataUrlIfBlob(activeSourceImg);
      const existingCutout = currentSlide?.productCutoutUrl || '';
      const effectiveSku = customSku.trim() || (product.sku && product.sku !== 'SKU-001' && product.sku !== 'SKU-CUSTOM' ? product.sku : '');
      const res = await apiClient.runPilotPreview({
        product_id: effectiveSku,
        title: customProductTitle.trim(),
        short_description: customShortDesc.trim(),
        full_description: customFullDesc.trim(),
        background_prompt: customBackgroundPrompt.trim(),
        image_url: normalizedImg,
        category: product.category,
        presentation_style: presentationStyle,
        slides_count: slidesCount,
        image_model: selectedModel,
        avoid_title_duplication: avoidTitleDuplication,
        clean_first_slide: cleanFirstSlide,
        product_scale_pct: productScalePct,
        canvas_width: canvasW,
        canvas_height: canvasH,
        logo_position: brandLogo.url
          ? (() => {
              const lNatW = logoImage?.naturalWidth || logoImage?.width || brandLogo.sizePx;
              const lNatH = logoImage?.naturalHeight || logoImage?.height || brandLogo.sizePx;
              const lFit = brandLogo.sizePx / Math.max(1, Math.max(lNatW, lNatH));
              const wPct = Math.min(55, Math.max(14, Math.ceil(((lNatW * lFit + 56) / Math.max(1, canvasW)) * 100) + 4));
              const hPct = Math.min(55, Math.max(14, Math.ceil(((lNatH * lFit + 56) / Math.max(1, canvasH)) * 100) + 4));
              return `${brandLogo.position}:${wPct}x${hPct}`;
            })()
          : '',
        selected_background_url: currentSlide?.pureBackgroundUrl || currentSlide?.backgroundUrl || '',
        lang,
      });

      const visionObj = (res.vision as Record<string, unknown>) || {};
      const recognizedName = String(visionObj.detected_product_name || '').trim();
      if (!customProductTitle.trim() && recognizedName) {
        setCustomProductTitle(recognizedName);
      }

      if (typeof res.task_id === 'number') setBackendTaskId(res.task_id);
      if (typeof res.db_product_id === 'number') setBackendProductId(res.db_product_id);

      if (Array.isArray(res.slides) && res.slides.length > 0) {
        const mappedSlides: LayoutSchema[] = res.slides.map((rawSlide: Record<string, unknown>, idx: number) => {
          const layoutObj = (rawSlide.layout_schema as Record<string, unknown>) || {};
          const rawLayers = Array.isArray(layoutObj.layers) ? (layoutObj.layers as Array<Record<string, unknown>>) : [];
          const rectLayers = rawLayers.filter((lr) => lr.type === 'rect');
          const textLayers = rawLayers.filter((lr) => lr.type === 'text');
          const bgFromApi = String(layoutObj.background_url || layoutObj.background_layer_url || '');
          const pureBgFromApi = String(layoutObj.pure_background_url || '');
          const sceneIncludesProduct = Boolean(layoutObj.scene_includes_product);

          const combinedLayers: CanvasLayerItem[] = textLayers.map((tLr, tIdx) => {
            const matchingRect = rectLayers.at(tIdx);
            const box = Array.isArray(matchingRect?.bbox)
              ? (matchingRect!.bbox as number[])
              : Array.isArray(tLr.bbox)
                ? (tLr.bbox as number[])
                : [0.06, 0.05 + tIdx * 0.76, 0.88, 0.13];
            return {
              id: String(tLr.id || `ai-layer-${idx + 1}-${tIdx + 1}`),
              type: tIdx === 0 ? 'title' : 'feature_box',
              text: String(tLr.text || ''),
              x: Math.round(Number(box.at(0) ?? 0.06) * canvasW),
              y: Math.round(Number(box.at(1) ?? 0.05) * canvasH),
              width: Math.round(Number(box.at(2) ?? 0.88) * canvasW),
              height: Math.round(Number(box.at(3) ?? 0.13) * canvasH),
              bgColor: String(matchingRect?.fill || tLr.bg_reference || '#ffffff'),
              textColor: String(tLr.color || '#0f172a'),
              fontSize: Math.max(22, Math.round(Number(tLr.font_size || 30) * (canvasW / 1080))),
              borderRadius: Number(matchingRect?.corner_radius ?? 18),
              opacity: Number(matchingRect?.opacity ?? 0.95),
              borderColor: 'transparent',
              borderWidth: 0,
              shadowBlur: Number(matchingRect?.shadow_blur ?? 24),
            };
          });

          return {
            slideIndex: Number(rawSlide.slide_index || idx + 1),
            slideRole: String(rawSlide.role || `Слайд ${idx + 1}`),
            backgroundUrl: bgFromApi,
            pureBackgroundUrl: pureBgFromApi,
            productCutoutUrl: sceneIncludesProduct ? '' : (existingCutout || normalizedImg),
            sceneIncludesProduct,
            productBBox: { x: 250, y: 240, width: 300, height: 340 },
            layers: combinedLayers,
          };
        });

        setSlides(mappedSlides);
        setSlidesCount(mappedSlides.length);
        setActiveSlideIdx(0);
        setSelectedLayerId(mappedSlides.at(0)?.layers.at(0)?.id || null);
      }

      const hasEmptySlide =
        Array.isArray(res.slides) &&
        res.slides.some((s: Record<string, unknown>) => {
          const lObj = (s.layout_schema as Record<string, unknown>) || {};
          return !String(lObj.background_url || lObj.background_layer_url || '').trim();
        });
      if (String(res.fsm_status) === 'FAILED' || hasEmptySlide) {
        setStatusBanner(
          `Модель ${selectedModel} не вернула изображение — токены автоматически возвращены на баланс. Попробуйте другую модель (например, NanoBanana 2.1 или GPT Image 2.5).`
        );
      } else {
        setStatusBanner(
          `Готово! FSM: ${String(res.fsm_status_label || res.fsm_status || 'PILOT_REVIEW')} · Модель: ${selectedModel} · Слайдов: ${slidesCount}`
        );
      }

    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Локальный режим Пилота');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePreviewCmsPublish = async () => {
    if (!backendTaskId) {
      setStatusBanner('Сначала нажмите «Сгенерировать ИИ-Пилот» для создания задачи в БД.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiClient.publishToWooCommerce({
        task_id: backendTaskId,
        output_format: exportFormat,
        output_quality: exportQuality,
        preview_only: true,
        lang,
      });
      const mediaCount = Array.isArray(res.media_plan) ? res.media_plan.length : 0;
      setStatusBanner(
        `Предпросмотр CMS готов: ${mediaCount} SEO-медиафайлов (${exportFormat.toUpperCase()}, ${exportQuality}%) и HTML-блок.`
      );
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Ошибка предпросмотра CMS');
    } finally {
      setIsLoading(false);
    }
  };

    const handleSelectAspect = (preset: CanvasAspectPreset) => {
    setAspectPreset(preset);
    if (preset !== 'custom') {
      setCanvasW(CANVAS_PRESETS[preset].w);
      setCanvasH(CANVAS_PRESETS[preset].h);
    }
  };

  const toDataUrlIfBlob = async (url: string): Promise<string> => {
    if (!url || !url.startsWith('blob:')) return url;
    const resp = await fetch(url);
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения'));
      reader.readAsDataURL(blob);
    });
  };

  const handleRemoveBgCpu = async () => {
    setIsLoading(true);
    setLoadingLabel('Удаляем фон товара нейросетью U2Net (CPU)...');
    try {
      const rawSrc = localProductImage || product.originalImageUrl || currentSlide.backgroundUrl;
      const normalizedSrc = await toDataUrlIfBlob(rawSrc);
      const res = await apiClient.removeProductBackground(normalizedSrc);
      setSlides((prev) =>
        prev.map((s, idx) =>
          idx === activeSlideIdx
            ? {
                ...s,
                productCutoutUrl: res.cutout_data_url,
                backgroundUrl: '',
              }
            : s
        )
      );
      setStatusBanner(`Фон товара удалён (${res.engine}, расход токенов: 0). Старый фон скрыт.`);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Ошибка удаления фона');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegenerateSingleSlide = async () => {
    setIsLoading(true);
    setLoadingLabel(`Перегенерируем только слайд #${currentSlide.slideIndex} (${selectedModel})...`);
    setStatusBanner(null);
    try {
      const normalizedImg = await toDataUrlIfBlob(localProductImage || product.originalImageUrl);
      const effectiveSku = customSku.trim() || (product.sku !== 'SKU-001' ? product.sku : 'SKU-CUSTOM');
      const res = await apiClient.runPilotPreview({
        product_id: effectiveSku,
        title: customProductTitle.trim(),
        short_description: customShortDesc.trim(),
        full_description: customFullDesc.trim(),
        image_url: normalizedImg,
        category: product.category,
        presentation_style: presentationStyle,
        slides_count: 1,
        image_model: selectedModel,
        avoid_title_duplication: avoidTitleDuplication,
        product_scale_pct: productScalePct,
        canvas_width: canvasW,
        canvas_height: canvasH,
        logo_position: brandLogo.url ? brandLogo.position : '',
        lang,
      });
      if (Array.isArray(res.slides) && res.slides.length > 0) {
        const rawSlide = (res.slides.at(0) as Record<string, unknown>) || {};
        const layoutObj = (rawSlide.layout_schema as Record<string, unknown>) || {};
        const newBg = String(layoutObj.background_url || layoutObj.background_layer_url || '');
        const sceneIncludesProduct = Boolean(layoutObj.scene_includes_product);
        setSlides((prev) =>
          prev.map((s, idx) =>
            idx === activeSlideIdx
              ? {
                  ...s,
                  backgroundUrl: newBg || s.backgroundUrl,
                  sceneIncludesProduct,
                  productCutoutUrl: sceneIncludesProduct ? '' : (s.productCutoutUrl || normalizedImg),
                }
              : s
          )
        );
      }
      setStatusBanner(`Слайд #${currentSlide.slideIndex} обновлён (модель: ${selectedModel}).`);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Ошибка перегенерации слайда');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUploadBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    try {
      const uploaded = await apiClient.uploadCustomBackground(file);
      setMyBackgrounds((prev) => [uploaded, ...prev]);
      setSlides((prev) =>
        prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, backgroundUrl: uploaded.asset_url } : s))
      );
      setStatusBanner(`Свой фон «${uploaded.name}» загружен и применён.`);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result || '');
        setSlides((prev) => prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, backgroundUrl: url } : s)));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBrandLogo((prev) => ({ ...prev, url: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const handleApprove = async () => {
    const spec = FORMAT_MIME_MAP[exportFormat] || FORMAT_MIME_MAP.webp;
    const bakedPreview = stageRef.current
      ? stageRef.current.toDataURL({ mimeType: spec.mime, quality: exportQuality / 100 })
      : product.generatedPreviewUrl;

    const carouselRecipes: Record<string, CarouselSlideRecipe> = {};
    slides.forEach((s, idx) => {
      const sNum = s.slideIndex || idx + 1;
      carouselRecipes[String(sNum)] = {
        slide_index: sNum,
        slide_role: s.slideRole,
        preset_id: s.presetId || '',
        selected_plate_ids:
          Array.isArray(s.selectedPlateIds) && s.selectedPlateIds.length > 0
            ? s.selectedPlateIds
            : selectedPlateIds,
        background_url: s.pureBackgroundUrl || s.backgroundUrl || '',
        layers: s.layers,
      };
    });

    try {
      const approved = await apiClient.approvePilotTemplate({
        name: `Pilot-${product.sku}`,
        pilot_product_id: backendProductId,
        style_code: 'minimal_light',
        approved_layout_schema: {
          lock_backgrounds: lockBackgrounds,
          lock_plate_style: lockPlateStyle,
          presentation_style: presentationStyle,
          image_model: selectedModel,
          slides_count: slidesCount,
          avoid_title_duplication: avoidTitleDuplication,
          clean_first_slide: cleanFirstSlide,
          selected_plate_ids: selectedPlateIds,
          carousel_recipes: carouselRecipes,
          background_prompt: customBackgroundPrompt.trim(),
          exportFormat,
          exportQuality,
          canvas_base: { width: canvasW, height: canvasH },
          brand_logo: brandLogo.url ? brandLogo : null,
          slides,
        },
      });
      localStorage.setItem('ai_pilot_template_id', String(approved.pilot_template_id));
      await refreshSavedLibraries();
      setStatusBanner(
        `Эталон #${approved.pilot_template_id} утверждён (${exportFormat.toUpperCase()}). Фоны и плашки сохранены в библиотеку.`
      );
    } catch {
      // Offline fallback in DEV_MOCK
    }

    onApprovePilot(product.id, {
      ...product,
      pilotApproved: true,
      status: 'READY_TO_PUBLISH',
      generatedPreviewUrl: bakedPreview,
      slides,
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-[260px] flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-bold text-slate-900">{t('pilot.header')}</span>
              <button
                type="button"
                onClick={() => setShowContextFields((v) => !v)}
                className="text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg cursor-pointer"
              >
                {showContextFields ? 'Скрыть поля описания ▲' : 'Уточнить название / артикул / описание ▼'}
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Все текстовые поля ниже необязательны — если оставить их пустыми, ИИ сам распознает товар по фотографии
            </p>
          </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ImageOutputFormat)}
              className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              title="Формат экспорта изображения"
            >
              <option value="webp">WebP</option>
              <option value="jpeg">JPEG (Pro)</option>
              <option value="avif">AVIF</option>
              <option value="png">PNG</option>
            </select>
            <span className="text-slate-300">|</span>
            <input
              type="number"
              min={40}
              max={100}
              value={exportQuality}
              disabled={exportFormat === 'png'}
              onChange={(e) => setExportQuality(Math.max(40, Math.min(100, Number(e.target.value) || 90)))}
              className="w-11 text-xs font-mono text-slate-700 bg-transparent text-right focus:outline-none"
              title="Качество сжатия (%)"
            />
            <span className="text-xs text-slate-400">%</span>
          </div>

          <input
            ref={productFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadProductPhotoInPilot}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => productFileInputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Загрузить фото товара
          </button>

          <button
            onClick={handleRemoveBgCpu}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
          >
            <Scissors className="w-4 h-4" />
            Вырезать фон (CPU)
          </button>

          <button
            onClick={handleGeneratePilotAI}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Сгенерировать ИИ-Пилот
          </button>

          <button
            type="button"
            onClick={handleRegenerateSingleSlide}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
            title="Перегенерировать только текущий открытый слайд без пересчёта всей воронки"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Обновить слайд #{currentSlide.slideIndex}
          </button>


          <button
            onClick={handleExportSlide}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Скачать {exportFormat.toUpperCase()}
          </button>

          <button
            onClick={handlePreviewCmsPublish}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <Send className="w-4 h-4 text-teal-600" />
            Предпросмотр CMS
          </button>

          <button
            onClick={handleApprove}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg text-white transition cursor-pointer ${
              product.pilotApproved
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <CheckCircle className="w-4 h-4" />
            {product.pilotApproved ? t('pilot.approved_badge') : t('pilot.approve_btn')}
          </button>
        </div>
        </div>

        {showContextFields && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200">
            <div className="md:col-span-8">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Название товара (необязательно)
              </label>
              <input
                type="text"
                value={customProductTitle}
                onChange={(e) => setCustomProductTitle(e.target.value)}
                placeholder="Оставьте пустым — ИИ сам определит товар по фото"
                className="w-full px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Артикул / SKU (необязательно)
              </label>
              <input
                type="text"
                value={customSku}
                onChange={(e) => setCustomSku(e.target.value)}
                placeholder="Например: ART-2045"
                className="w-full px-3 py-1.5 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Краткое описание / ключевые акценты (необязательно)
              </label>
              <textarea
                rows={2}
                value={customShortDesc}
                onChange={(e) => setCustomShortDesc(e.target.value)}
                placeholder="Главные преимущества, материал, назначение..."
                className="w-full px-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>
            <div className="md:col-span-7">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Полное описание и технические характеристики (необязательно)
              </label>
              <textarea
                rows={2}
                value={customFullDesc}
                onChange={(e) => setCustomFullDesc(e.target.value)}
                placeholder="Мощность, размеры, комплектация, совместимость — поможет ИИ составить точные УТП и SEO..."
                className="w-full px-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>
            <div className="md:col-span-12">
              <label className="block text-[11px] font-semibold text-indigo-700 mb-1">
                Что бы вы хотели сделать в качестве фона и атмосферы слайда? (необязательно)
              </label>
              <input
                type="text"
                value={customBackgroundPrompt}
                onChange={(e) => setCustomBackgroundPrompt(e.target.value)}
                placeholder="Оставьте пустым — ИИ сам подберёт фон под товар. Или напишите пожелание: например, светлая минималистичная студия, мастерская, природа..."
                className="w-full px-3 py-1.5 text-xs text-slate-900 bg-indigo-50/40 border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        )}
      </div>

      {statusBanner && (
        <div className="text-xs font-medium text-indigo-900 bg-indigo-50 border border-indigo-200 px-4 py-2.5 rounded-lg">
          {statusBanner}
        </div>
      )}

      <div className="bg-white px-4 py-3.5 rounded-xl border border-slate-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 px-1.5">Площадка:</span>
              <button
                type="button"
                onClick={() => {
                  setPresentationStyle('cms_clean');
                  setCleanFirstSlide(true);
                  handleSelectAspect('1:1');
                  const targetCount = Math.max(2, slidesCount);
                  syncSlidesCountTabs(targetCount, true);
                  setSlides((prev) =>
                    prev.map((s, idx) => ({
                      ...s,
                      backgroundUrl: '',
                      pureBackgroundUrl: '',
                      layers: idx === 0 ? [] : s.layers,
                    }))
                  );
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                  presentationStyle === 'cms_clean'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Спокойный экспертный стиль 1:1 для собственного сайта (1-й слайд чистый --reveal1, 2-й с инфографикой --reveal2)"
              >
                Свой сайт (CMS)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPresentationStyle('marketplace_bold');
                  setCleanFirstSlide(false);
                  handleSelectAspect('3:4');
                  setSlides((prev) => prev.map((s) => ({ ...s, backgroundUrl: '', pureBackgroundUrl: '' })));
                }}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition cursor-pointer ${
                  presentationStyle === 'marketplace_bold'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Яркая конверсионная инфографика в вертикальном формате 3:4 (1080×1440) для Ozon и Wildberries"
              >
                Маркетплейсы (Ozon/WB)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">Модель ИИ:</label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {modelsCatalog.length > 0 ? (
                  modelsCatalog.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {lang === 'en' ? m.badge_en : m.badge_ru} (×{m.cost_multiplier} ток.)
                    </option>
                  ))
                ) : (
                  <>
                    <option value="gemini-nano-banana-2.1">NanoBanana 2.1 — Базовая / Быстрая (×1.0 ток.)</option>
                    <option value="gemini-3-pro-image">NanoBanana Pro — Макс. детализация (×2.0 ток.)</option>
                    <option value="flux-2-pro">FLUX.2 [pro] — Студийный рендер (×1.8 ток.)</option>
                    <option value="flux-1-kontext-pro">Flux 1 Kontext Pro — Контекстная сцена (×1.9 ток.)</option>
                    <option value="gpt-image-2.5-flare">GPT Image 2.5 Flare — Премиум сцены (×2.2 ток.)</option>
                  </>
                )}
              </select>
            </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-700">Слайдов в воронке:</label>
            <select
              value={slidesCount}
              onChange={(e) => syncSlidesCountTabs(Number(e.target.value) || 5)}
              className="px-2.5 py-1.5 text-xs font-bold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'слайд' : n < 5 ? 'слайда' : 'слайдов'}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={avoidTitleDuplication}
              onChange={(e) => setAvoidTitleDuplication(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Не дублировать название товара на слайдах
          </label>

          <label
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer"
            title="Слайд #1 остаётся чистым фото товара на фоне (--reveal1), а на Слайде #2 появляется инфографика поверх того же фона (--reveal2)"
          >
            <input
              type="checkbox"
              checked={cleanFirstSlide}
              onChange={(e) => {
                const checked = e.target.checked;
                setCleanFirstSlide(checked);
                const nextCount = checked && slidesCount < 2 ? 2 : slidesCount;
                syncSlidesCountTabs(nextCount, checked);
              }}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Первый слайд без инфографики (дубль фона на 2-м слайде)
          </label>
        </div>
        </div>

        {(() => {
          const activeModelObj = modelsCatalog.find((m) => m.id === selectedModel);
          if (!activeModelObj) return null;
          return (
            <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-slate-700">
              <span className="inline-flex items-center px-2 py-0.5 rounded font-semibold bg-blue-100 text-blue-800">
                {lang === 'en' ? activeModelObj.badge_en : activeModelObj.badge_ru}
              </span>
              <span>{lang === 'en' ? activeModelObj.description_en : activeModelObj.description_ru}</span>
            </div>
          );
        })()}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lockBackgrounds}
              onChange={(e) => setLockBackgrounds(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Фиксировать фоны по слайдам для всей серии
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={lockPlateStyle}
              onChange={(e) => setLockPlateStyle(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Фиксировать стиль плашек (с автоподгонкой под длину текста)
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const targetBg = currentSlide?.pureBackgroundUrl || currentSlide?.backgroundUrl || '';
              if (!targetBg) {
                setStatusBanner('На текущем слайде пока нет фона для сохранения.');
                return;
              }
              try {
                const label = `${customProductTitle.trim() || product.name || 'Фон'} (слайд #${currentSlide.slideIndex})`;
                const saved = await apiClient.saveMyBackground({ name: label, asset_url: targetBg });
                setMyBackgrounds((prev) => [saved, ...prev]);
                setLibraryTab('backgrounds');
                setStatusBanner(`Фон «${saved.name}» сохранён в библиотеку «Мои фоны»!`);
              } catch (err) {
                setStatusBanner(err instanceof Error ? err.message : 'Не удалось сохранить фон');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Сохранить фон
          </button>
          <button
            type="button"
            onClick={() => setLibraryTab(libraryTab === 'backgrounds' ? 'none' : 'backgrounds')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              libraryTab === 'backgrounds'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Мои фоны ({myBackgrounds.length})
          </button>
          <button
            type="button"
            onClick={() => setLibraryTab(libraryTab === 'plates' ? 'none' : 'plates')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              libraryTab === 'plates'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Мои плашки ({myPlates.length})
          </button>
        </div>
      </div>

      {libraryTab === 'backgrounds' && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              Библиотека 2D-фонов (клик по карточке — применить к текущему слайду):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setIsLoading(true);
                  setLoadingLabel('Генерируем 16 стартовых 2D-фонов (1:1 и 3:4)...');
                  try {
                    const seeded = await apiClient.seedStarterLibrary();
                    await refreshSavedLibraries();
                    setStatusBanner(`Библиотека пополнена: добавлено ${seeded.created_count} 2D-фонов (всего в наборе: ${seeded.total_templates}).`);
                  } catch (err) {
                    setStatusBanner(err instanceof Error ? err.message : 'Ошибка генерации стартовой библиотеки');
                  } finally {
                    setIsLoading(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Наполнить библиотеку (16 фонов)
              </button>
              <input ref={bgFileInputRef} type="file" accept="image/*" onChange={handleUploadBgFile} className="hidden" />
              <button
                type="button"
                onClick={() => bgFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Загрузить свой фон с ПК
              </button>
            </div>
          </div>

          {myBackgrounds.length === 0 ? (
            <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
              Пока нет сохранённых фонов. Нажмите «Наполнить библиотеку (16 фонов)» или загрузите свой фон с ПК.
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {myBackgrounds.map((bg) => (
                <div
                  key={bg.id}
                  className="group relative flex flex-col items-start border border-slate-200 rounded-lg p-1.5 hover:border-blue-500 bg-white"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSlides((prev) =>
                        prev.map((s, idx) => {
                          const syncRevealPair = cleanFirstSlide && (activeSlideIdx === 0 || activeSlideIdx === 1) && (idx === 0 || idx === 1);
                          if (idx === activeSlideIdx || syncRevealPair) {
                            return { ...s, backgroundUrl: bg.asset_url, pureBackgroundUrl: bg.asset_url };
                          }
                          return s;
                        })
                      )
                    }
                    className="flex flex-col items-start cursor-pointer"
                  >
                    <img src={bg.asset_url} alt={bg.name} className="w-20 h-20 object-cover rounded bg-slate-100" />
                    <span className="text-[11px] text-slate-600 mt-1 max-w-[80px] truncate">{bg.name}</span>
                  </button>
                  <button
                    type="button"
                    title="Удалить фон"
                    onClick={async (e) => {
                      e.stopPropagation();
                      try {
                        await apiClient.deleteUserAsset(bg.id);
                        setMyBackgrounds((prev) => prev.filter((item) => item.id !== bg.id));
                      } catch {
                        // Игнорируем ошибку удаления
                      }
                    }}
                    className="absolute top-1 right-1 p-1 rounded bg-white/90 text-slate-500 hover:text-rose-600 shadow-xs opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {libraryTab === 'plates' && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              Готовые связки адаптивных плашек (с авто-подбором цвета под фон и товар):
            </span>
            {selectedPlateIds.length > 0 && (
              <button
                type="button"
                onClick={() => handleApplyPlatePresetOrSingle(selectedPlateIds)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Пересчитать гармонию цветов
              </button>
            )}
          </div>
          {slidePresets.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {slidePresets.map((pr) => (
                <button
                  key={pr.preset_id}
                  type="button"
                  onClick={() => handleApplyPlatePresetOrSingle(pr.plate_ids, pr.preset_id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                    currentSlide.presetId === pr.preset_id
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                  }`}
                >
                  {lang === 'en' ? pr.name.en : pr.name.ru}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder={`Мой пресет для Слайда #${currentSlide.slideIndex}...`}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-slate-50 min-w-[210px]"
            />
            <button
              type="button"
              onClick={async () => {
                const platesForSave =
                  (currentSlide.selectedPlateIds && currentSlide.selectedPlateIds.length > 0
                    ? currentSlide.selectedPlateIds
                    : selectedPlateIds.length > 0
                      ? selectedPlateIds
                      : currentSlide.layers.map((l) => l.plateId || '').filter(Boolean));
                if (platesForSave.length === 0 && currentSlide.layers.length === 0) {
                  setStatusBanner('Сначала добавьте или выберите хотя бы одну плашку на текущем слайде.');
                  return;
                }
                const title = newPresetName.trim() || `Пресет слайда #${currentSlide.slideIndex}`;
                try {
                  const created = await apiClient.createUserPlatePreset({
                    name: title,
                    plate_ids: platesForSave.length > 0 ? platesForSave : ['pill_gradient_accent'],
                    layers_template: currentSlide.layers as unknown as Array<Record<string, unknown>>,
                    presentation_style: presentationStyle,
                  });
                  setUserPlatePresets((prev) => [created, ...prev]);
                  setNewPresetName('');
                  setStatusBanner(`Пресет «${created.name}» сохранён в «Мои пресеты»!`);
                } catch (err) {
                  setStatusBanner(err instanceof Error ? err.message : 'Не удалось сохранить пресет плашек');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Сохранить как мой пресет
            </button>
          </div>

          {userPlatePresets.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold text-emerald-800">Мои сохранённые пресеты связок плашек:</div>
              <div className="flex flex-wrap gap-2">
                {userPlatePresets.map((up) => (
                  <div
                    key={up.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        handleApplyPlatePresetOrSingle(up.plate_ids, `user_${up.id}`, up.layers_template)
                      }
                      className="cursor-pointer hover:underline"
                    >
                      {up.name}
                    </button>
                    <button
                      type="button"
                      title="Удалить пресет"
                      onClick={async () => {
                        try {
                          await apiClient.deleteUserPlatePreset(up.id);
                          setUserPlatePresets((prev) => prev.filter((item) => item.id !== up.id));
                        } catch {
                          // Игнорируем ошибку удаления
                        }
                      }}
                      className="text-emerald-700 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {platesCatalog.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600">
                  Плашки и выноски (клик — добавить на слайд):
                </span>
                <div>
                  <input
                    ref={customPlateFileInputRef}
                    type="file"
                    accept=".svg,.png,image/svg+xml,image/png"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.item(0);
                      if (!file) return;
                      e.target.value = '';
                      if (cleanFirstSlide && activeSlideIdx === 0) {
                        setStatusBanner('Слайд #1 в режиме чистого первого слайда (--reveal1) остаётся без плашек.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        const rawUrl = String(reader.result || '');
                        const img = new window.Image();
                        img.onload = () => {
                          const c = document.createElement('canvas');
                          c.width = Math.max(120, img.naturalWidth || 320);
                          c.height = Math.max(48, img.naturalHeight || 96);
                          c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
                          const pngSprite = c.toDataURL('image/png');
                          const newLayer: CanvasLayerItem = {
                            id: `figma-plate-${Date.now()}`,
                            type: 'feature_box',
                            text: customProductTitle.trim() || 'Ваше преимущество',
                            x: Math.round(canvasW * 0.08),
                            y: Math.round(canvasH * 0.12),
                            width: 320,
                            height: 68,
                            bgColor: '#0f172a',
                            textColor: '#ffffff',
                            fontSize: 20,
                            borderRadius: 12,
                            customPlateUrl: pngSprite,
                            nineSlice: { left: 24, right: 24, top: 20, bottom: 20 },
                            visible: true,
                          };
                          const sized = { ...newLayer, ...measureShrinkWrapLayer(newLayer) };
                          setSlides((prev) =>
                            prev.map((s, idx) =>
                              idx === activeSlideIdx ? { ...s, layers: [...s.layers, sized] } : s
                            )
                          );
                          setSelectedLayerId(sized.id);
                          setStatusBanner(`Пользовательская плашка «${file.name}» добавлена с 9-slice растягиванием.`);
                        };
                        img.src = rawUrl;
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => customPlateFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Загрузить свою SVG/PNG плашку (Figma)
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {platesCatalog.map((pl) => (
                  <PlateCatalogCard
                    key={pl.id}
                    plate={pl}
                    label={lang === 'en' ? pl.name.en : pl.name.ru}
                    onClick={() => handleApplyPlatePresetOrSingle([pl.id], '', undefined, true)}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="text-xs font-bold text-slate-700 pt-2 border-t border-slate-100">Сохранённые стили из ваших пилотов:</div>
          {myPlates.length === 0 ? (
            <div className="text-xs text-slate-400">Пока нет сохранённых плашек. Утвердите первый пилот, чтобы сохранить его стиль.</div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {myPlates.map((pl) => {
                const bgColor = pl.style_passport?.bgColor || '#0f172a';
                const textColor = pl.style_passport?.textColor || '#ffffff';
                const borderRadius = Number(pl.style_passport?.borderRadius ?? 10);
                const fontSize = Number(pl.style_passport?.fontSize ?? 20);
                return (
                  <div
                    key={pl.id}
                    style={{ backgroundColor: bgColor, color: textColor, borderRadius: `${borderRadius}px` }}
                    className="inline-flex items-center gap-1.5 pl-3.5 pr-2 py-1.5 text-xs font-bold shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (cleanFirstSlide && activeSlideIdx === 0) {
                          setStatusBanner('Слайд #1 в режиме чистого первого слайда (--reveal1) остаётся без плашек. Переключитесь на Слайд #2 или выше.');
                          return;
                        }
                        setSlides((prev) =>
                          prev.map((s, idx) => {
                            if (idx !== activeSlideIdx) return s;
                            if (s.layers.length === 0) {
                              const createdLayer: CanvasLayerItem = {
                                id: `plate-style-${Date.now()}`,
                                type: 'title',
                                text: customProductTitle.trim() || product.name || 'Преимущество товара',
                                x: Math.round(canvasW * 0.06),
                                y: Math.round(canvasH * 0.06),
                                width: 320,
                                height: 56,
                                bgColor,
                                textColor,
                                fontSize,
                                borderRadius,
                                visible: true,
                              };
                              const sized = { ...createdLayer, ...measureShrinkWrapLayer(createdLayer) };
                              setSelectedLayerId(sized.id);
                              return { ...s, layers: [sized] };
                            }
                            return {
                              ...s,
                              layers: s.layers.map((l) => ({
                                ...l,
                                bgColor,
                                textColor,
                                borderRadius,
                              })),
                            };
                          })
                        );
                        setStatusBanner(`Применён стиль «${pl.name}» к Слайду #${currentSlide.slideIndex}.`);
                      }}
                      className="hover:opacity-90 cursor-pointer"
                    >
                      {pl.name}
                    </button>
                    <button
                      type="button"
                      title="Удалить сохранённый стиль плашки"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await apiClient.deleteMyPlate(pl.id);
                          setMyPlates((prev) => prev.filter((item) => item.id !== pl.id));
                          setStatusBanner(`Стиль плашки «${pl.name}» удалён.`);
                        } catch (err) {
                          setStatusBanner(err instanceof Error ? err.message : 'Не удалось удалить стиль плашки');
                        }
                      }}
                      className="p-1 rounded hover:bg-black/20 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-slate-200/70 p-4 rounded-xl border border-slate-300 flex flex-col justify-between items-center gap-4 overflow-hidden">
          <div className="relative bg-white shadow-md rounded-lg overflow-hidden border border-slate-300">
            {isLoading && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/55 backdrop-blur-xs text-white p-6 text-center">
                <div className="relative flex items-center justify-center w-20 h-20 mb-4">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-35 animate-ping" />
                  <span className="absolute inline-flex h-14 w-14 rounded-full bg-indigo-400 opacity-50 animate-pulse" />
                  <span className="relative inline-flex rounded-full h-9 w-9 border-3 border-white border-t-transparent animate-spin" />
                </div>
                <p className="text-sm font-semibold tracking-wide drop-shadow-xs">
                  {loadingLabel || 'Обработка изображения...'}
                </p>
                <p className="text-xs text-slate-200 mt-1">
                  Пожалуйста, не закрывайте вкладку — идёт рендеринг
                </p>
              </div>
            )}
            {(() => {
              const previewScale = Math.min(540 / canvasW, 540 / canvasH);
              return (
                <Stage
                  ref={stageRef}
                  width={Math.round(canvasW * previewScale)}
                  height={Math.round(canvasH * previewScale)}
                  scaleX={previewScale}
                  scaleY={previewScale}
                >
                  <SlideCanvasContent
                    slide={currentSlide}
                    canvasW={canvasW}
                    canvasH={canvasH}
                    productScalePct={productScalePct}
                    brandLogo={brandLogo}
                    selectedLayerId={selectedLayerId}
                    interactive
                    onSelectLayer={(id) => setSelectedLayerId(id)}
                    onDragLayer={(id, x, y) => updateLayer(id, { x, y })}
                  />
                </Stage>
              );
            })()}
          </div>

          <div className="w-full pt-3 border-t border-slate-300/80">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Лента слайдов карусели ({slides.slice(0, slidesCount).length} из {slidesCount})
              </span>
              <span className="text-[11px] text-slate-500">
                Активен: Слайд {currentSlide.slideIndex}
              </span>
            </div>
            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              {slides.slice(0, slidesCount).map((s, idx) => (
                <SlideFilmstripCard
                  key={s.slideIndex}
                  slide={s}
                  isActive={idx === activeSlideIdx}
                  cleanFirstSlide={cleanFirstSlide}
                  canvasW={canvasW}
                  canvasH={canvasH}
                  productScalePct={productScalePct}
                  brandLogo={brandLogo}
                  onClick={() => {
                    setActiveSlideIdx(idx);
                    setSelectedLayerId(s.layers.at(0)?.id || null);
                    if (Array.isArray(s.selectedPlateIds)) {
                      setSelectedPlateIds(s.selectedPlateIds);
                    }
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white p-5 rounded-xl border border-slate-200 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Layers className="w-4 h-4 text-blue-600" />
              {t('pilot.layers_title')}
            </div>
            <button
              onClick={handleAddLayer}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('pilot.add_layer')}
            </button>
          </div>
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {currentSlide.layers.map((layer) => (
              <div
                key={layer.id}
                onClick={() => setSelectedLayerId(layer.id)}
                className={`flex items-center justify-between p-2.5 rounded-lg border text-sm cursor-pointer ${
                  layer.id === selectedLayerId
                    ? 'border-blue-500 bg-blue-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="truncate font-medium text-slate-800">{layer.text}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteLayer(layer.id);
                  }}
                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {selectedLayer && (
            <div className="space-y-4 pt-3 border-t border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('pilot.text_label')} (Enter — новая строка для ступенчатых/KPI-плашек)
                </label>
                <textarea
                  rows={2}
                  value={selectedLayer.text}
                  onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Назначение слоя при серии
                </label>
                <select
                  value={selectedLayer.type}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, {
                      type: e.target.value as CanvasLayerItem['type'],
                    })
                  }
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="title">Заголовок товара (подставляется из товара)</option>
                  <option value="subtitle">Подзаголовок товара (подставляется из товара)</option>
                  <option value="feature_box">Преимущество товара (подставляется из товара)</option>
                  <option value="badge">Общий бейдж серии (сохраняет текст пилота)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('pilot.bg_color')}
                  </label>
                  <input
                    type="color"
                    value={selectedLayer.bgColor}
                    onChange={(e) => updateLayer(selectedLayer.id, { bgColor: e.target.value })}
                    className="w-full h-9 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('pilot.text_color')}
                  </label>
                  <input
                    type="color"
                    value={selectedLayer.textColor}
                    onChange={(e) => updateLayer(selectedLayer.id, { textColor: e.target.value })}
                    className="w-full h-9 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('pilot.font_size')}
                  </label>
                  <input
                    type="number"
                    min={12}
                    max={48}
                    value={selectedLayer.fontSize}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) || 16 })
                    }
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
                            <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Гарнитура шрифта</label>
                  <select
                    value={selectedLayer.fontFamily || 'Inter'}
                    onChange={(e) => updateLayer(selectedLayer.id, { fontFamily: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {FONT_FAMILIES.map((ff) => (
                      <option key={ff} value={ff}>{ff}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Начертание</label>
                  <select
                    value={selectedLayer.fontStyle || 'bold'}
                    onChange={(e) => updateLayer(selectedLayer.id, { fontStyle: e.target.value as 'bold' | 'normal' })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="bold">Жирный</option>
                    <option value="normal">Обычный</option>
                  </select>
                </div>
              </div>
            </div>
          )}
                    <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">Масштаб товара на холсте</span>
              <span className="text-xs font-mono font-semibold text-blue-700">{productScalePct}%</span>
            </div>
            <input
              type="range"
              min={35}
              max={95}
              value={productScalePct}
              onChange={(e) => setProductScalePct(Number(e.target.value) || 64)}
              className="w-full accent-blue-600 cursor-pointer"
            />
            <div className="text-xs font-bold text-slate-700 uppercase">Размер слайда (px) и Логотип</div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CANVAS_PRESETS) as Array<Exclude<CanvasAspectPreset, 'custom'>>).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectAspect(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                    aspectPreset === key ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  {CANVAS_PRESETS[key].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={300}
                max={4096}
                value={canvasW}
                onChange={(e) => { setAspectPreset('custom'); setCanvasW(Math.max(300, Number(e.target.value) || 1080)); }}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                title="Ширина холста (px)"
              />
              <input
                type="number"
                min={300}
                max={4096}
                value={canvasH}
                onChange={(e) => { setAspectPreset('custom'); setCanvasH(Math.max(300, Number(e.target.value) || 1080)); }}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                title="Высота холста (px)"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <input ref={logoFileInputRef} type="file" accept="image/*" onChange={handleUploadLogoFile} className="hidden" />
              <button
                type="button"
                onClick={() => logoFileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {brandLogo.url ? 'Заменить логотип' : 'Загрузить логотип (PNG/SVG)'}
              </button>
              {brandLogo.url && (
                <select
                  value={brandLogo.position}
                  onChange={(e) => setBrandLogo((p) => ({ ...p, position: e.target.value as BrandLogoConfig['position'] }))}
                  className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="top-left">Слева вверху</option>
                  <option value="top-right">Справа вверху</option>
                  <option value="bottom-left">Слева внизу</option>
                  <option value="bottom-right">Справа внизу</option>
                </select>
              )}
            </div>
            {brandLogo.url && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Размер логотипа</span>
                    <span className="font-mono text-blue-700">{brandLogo.sizePx}px</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={360}
                    value={brandLogo.sizePx}
                    onChange={(e) => setBrandLogo((p) => ({ ...p, sizePx: Number(e.target.value) || 110 }))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Прозрачность</span>
                    <span className="font-mono text-blue-700">{Math.round(brandLogo.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(brandLogo.opacity * 100)}
                    onChange={(e) => setBrandLogo((p) => ({ ...p, opacity: Math.max(0.1, Math.min(1, (Number(e.target.value) || 92) / 100)) }))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
