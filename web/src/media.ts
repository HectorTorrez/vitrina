const VARIANT_WIDTHS = [160, 320, 480, 640, 960, 1280, 1600] as const;
type VariantWidth = (typeof VARIANT_WIDTHS)[number];

const uploaded = /^\/media\/[a-z0-9]{26}\.(jpg|png|webp)$/;

export function isResizable(src: string | undefined): src is string {
  return Boolean(src && uploaded.test(src));
}

export function mediaVariant(src: string, width: VariantWidth): string;
export function mediaVariant(src: string | undefined, width: VariantWidth): string | undefined;
export function mediaVariant(src: string | undefined, width: VariantWidth) {
  return isResizable(src) ? src + "?w=" + width : src;
}

export function responsiveImage(src: string, sizes: string, max: VariantWidth = 1600) {
  if (!isResizable(src)) return { src };
  const widths = VARIANT_WIDTHS.filter((w) => w >= 320 && w <= max);
  return {
    src: mediaVariant(src, Math.min(960, max) as VariantWidth),
    srcSet: widths.map((w) => `${src}?w=${w} ${w}w`).join(", "),
    sizes,
  };
}
