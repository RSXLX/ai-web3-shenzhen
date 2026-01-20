import { get, post, put, del } from './index'

export interface CarouselItem {
  id: string
  title: string
  image_url: string
  link_url: string
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CreateCarouselPayload {
  title: string
  image_url: string
  link_url?: string
  sort_order?: number
  is_active?: boolean
}

export function getCarouselItems() {
  return get<{ items: CarouselItem[] }>('/admin/carousel')
}

export function createCarouselItem(payload: CreateCarouselPayload) {
  return post<CarouselItem>('/admin/carousel', payload)
}

export function updateCarouselItem(id: string, payload: Partial<CreateCarouselPayload>) {
  return put<CarouselItem>(`/admin/carousel/${id}`, payload)
}

export function deleteCarouselItem(id: string) {
  return del<void>(`/admin/carousel/${id}`)
}
