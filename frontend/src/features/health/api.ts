import { api } from '../../lib/api/client'
import type { components } from '../../lib/api/schema'

export type HealthResponse = components['schemas']['HealthResponse']
export type ComponentStatus = components['schemas']['ComponentStatus']

export async function fetchHealth(): Promise<HealthResponse> {
  const { data, error } = await api.GET('/api/v1/health')
  if (error || !data) {
    throw new Error('La API respondió con un error al consultar el estado')
  }
  return data
}
