import { apiClient } from '../apiClient'

export async function getRewardsConfig() {
  return apiClient.get('/api/rewards/config')
}

export async function getRewardsStatus() {
  return apiClient.get('/api/rewards/status')
}

export async function postRewardsCheckin() {
  return apiClient.post('/api/rewards/checkin', {})
}

export async function postRewardsClaim(body: any = {}) {
  return apiClient.post('/api/rewards/claim', body)
}

export async function getRewardsCalendar() {
  return apiClient.get('/api/rewards/calendar')
}