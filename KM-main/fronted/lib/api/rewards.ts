import { apiClient } from '../apiClient'

export async function getRewardsConfig() {
  return apiClient.get('/api/v1/rewards/config')
}

export async function getRewardsStatus() {
  return apiClient.get('/api/v1/rewards/status')
}

export async function postRewardsCheckin() {
  return apiClient.post('/api/v1/rewards/checkin', {}, { headers: { 'x-no-401-auto': 'true' } })
}

export async function getClaimStatus() {
  return apiClient.get('/api/v1/rewards/claim/status')
}

export async function getRewardsCalendar() {
  return apiClient.get('/api/v1/rewards/calendar')
}