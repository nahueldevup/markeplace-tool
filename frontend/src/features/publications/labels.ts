export type PublicationStatus =
  | 'borrador'
  | 'en_revision'
  | 'lista_para_publicar'
  | 'publicada'
  | 'pausada'
  | 'vendida'
  | 'vencida'
  | 'archivada'

const STATUS_LABELS: Record<string, string> = {
  borrador: 'Borrador',
  en_revision: 'En revisión',
  lista_para_publicar: 'Lista para publicar',
  publicada: 'Publicada',
  pausada: 'Pausada',
  vendida: 'Vendida',
  vencida: 'Vencida',
  archivada: 'Archivada',
}

export function publicationStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status
}

export function publicationStatusTone(
  status: string,
): 'neutral' | 'accent' | 'success' | 'warning' {
  switch (status) {
    case 'lista_para_publicar':
      return 'success'
    case 'en_revision':
      return 'warning'
    case 'borrador':
      return 'accent'
    default:
      return 'neutral'
  }
}
