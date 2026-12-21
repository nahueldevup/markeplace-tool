import type {
  ImageAssetRead,
  ImageWarning,
  MetadataReport,
  QualityReport,
} from '../../lib/api/types'

const WARNING_LABELS: Record<string, string> = {
  low_resolution: 'Baja resolución',
  low_sharpness: 'Nitidez baja',
  dark_image: 'Imagen oscura',
  overexposed_image: 'Imagen sobreexpuesta',
  exact_duplicate: 'Duplicado exacto',
  visual_similarity: 'Similitud visual',
}

export function warningLabel(code: string): string {
  return WARNING_LABELS[code] ?? code
}

export function warningCategoryLabel(category: ImageWarning['category']): string {
  return category === 'quality' ? 'Calidad' : 'Duplicados'
}

const BRIGHTNESS_LABELS: Record<QualityReport['brightness_level'], string> = {
  dark: 'Oscura',
  balanced: 'Equilibrada',
  bright: 'Sobreexpuesta',
}

const SHARPNESS_LABELS: Record<QualityReport['sharpness_level'], string> = {
  sharp: 'Nítida',
  blurry: 'Borrosa',
}

const RESOLUTION_LABELS: Record<QualityReport['resolution_level'], string> = {
  low: 'Baja',
  ok: 'Adecuada',
  high: 'Alta',
}

export function brightnessLevelLabel(level: QualityReport['brightness_level']): string {
  return BRIGHTNESS_LABELS[level]
}

export function sharpnessLevelLabel(level: QualityReport['sharpness_level']): string {
  return SHARPNESS_LABELS[level]
}

export function resolutionLevelLabel(level: QualityReport['resolution_level']): string {
  return RESOLUTION_LABELS[level]
}

export function orientationLabel(
  image: Pick<ImageAssetRead, 'exif_orientation' | 'orientation_corrected'>,
): string {
  if (image.exif_orientation === null || image.exif_orientation === 1) {
    return 'Sin rotación EXIF'
  }
  if (image.orientation_corrected) {
    return `Corregida en la copia (EXIF ${image.exif_orientation})`
  }
  return `Orientación EXIF ${image.exif_orientation} sin corregir`
}

export function metadataSummary(report: MetadataReport): string {
  if (!report.verified_clean) {
    return 'Limpieza no verificada'
  }
  return `Limpieza verificada con ExifTool ${report.exiftool_version}`
}
