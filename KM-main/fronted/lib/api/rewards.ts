import { apiClient } from '../apiClient'

export async function getRewardsConfig() {
  return apiClient.get('/api/rewards/config')
}

export async function getRewardsStatus() {
  return apiClient.get('/api/rewards/status')
}

export async function postRewardsCheckin() {
  return apiClient.post('/api/rewards/checkin', {}, { headers: { 'x-no-401-auto': 'true' } })
}

export async function getClaimStatus() {
  return apiClient.get('/api/rewards/claim/status')
}

export async function getRewardsCalendar() {
  return apiClient.get('/api/rewards/calendar')
}