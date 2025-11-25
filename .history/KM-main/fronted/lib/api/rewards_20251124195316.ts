import { apiClient } from '../apiClient'

export async function getRewardsConfig() {
  return apiClient.get('/rewards/config')
}

export async function getRewardsStatus() {
  return apiClient.get('/rewards/status')
}

export async function postRewardsCheckin() {
  return apiClient.post('/rewards/checkin', {})
}

export async function getClaimStatus() {
  return apiClient.get('/rewards/claim/status')
}

export async function getRewardsCalendar() {
  return apiClient.get('/rewards/calendar')
}