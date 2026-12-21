import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Extracts a human-readable error message from Axios / FastAPI error responses.
 */
export function extractApiError(err, fallback = 'Terjadi kesalahan pada server.') {
  if (!err) return fallback;

  const detail = err.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const loc = Array.isArray(item.loc) ? item.loc.slice(1).join('.') : '';
        const msg = item.msg || JSON.stringify(item);
        return loc ? `${loc}: ${msg}` : msg;
      })
      .join(' | ');
  }
  if (err.response?.data?.message) {
    return err.response.data.message;
  }
  if (err.message) {
    return err.message;
  }
  return fallback;
}

// --- Dashboard & System ---

export async function getDashboard() {
  const { data } = await apiClient.get('/dashboard');
  return data;
}

export async function resetSystem() {
  const { data } = await apiClient.post('/system/reset');
  return data;
}

// --- Criteria (Phase 1: Intelligence) ---

export async function getCriteria() {
  const { data } = await apiClient.get('/criteria');
  return data;
}

export async function updateCriteriaBulk(weightsOrPayload) {
  const body = Array.isArray(weightsOrPayload)
    ? { weights: weightsOrPayload }
    : weightsOrPayload;
  const { data } = await apiClient.put('/criteria/bulk', body);
  return data;
}

export async function createCriterion(payload) {
  const { data } = await apiClient.post('/criteria', payload);
  return data;
}

export async function deleteCriterion(id) {
  const { data } = await apiClient.delete(`/criteria/${id}`);
  return data;
}

// --- Alternatives & Scores (Phase 1: Intelligence) ---

export async function getAlternatives(params = {}) {
  const cleanParams = {};
  if (params.search && params.search.trim() !== '') {
    cleanParams.search = params.search.trim();
  }
  if (params.source_type && params.source_type !== 'all') {
    cleanParams.source_type = params.source_type;
  }
  const { data } = await apiClient.get('/alternatives', { params: cleanParams });
  return data;
}

export async function createAlternative(payload) {
  const { data } = await apiClient.post('/alternatives', payload);
  return data;
}

export async function updateAlternative(id, payload) {
  const { data } = await apiClient.put(`/alternatives/${id}`, payload);
  return data;
}

export async function deleteAlternative(id) {
  const { data } = await apiClient.delete(`/alternatives/${id}`);
  return data;
}

export const exportAlternativesCsvUrl = `${API_BASE_URL}/alternatives/export-csv`;

export async function downloadAlternativesCsv() {
  const response = await apiClient.get('/alternatives/export-csv', {
    responseType: 'blob',
  });
  triggerBlobDownload(response.data, 'warungin_alternatives.csv');
}

// --- AHP Pairwise (Phase 2: Design) ---

export async function getAhp() {
  const { data } = await apiClient.get('/ahp');
  return data;
}

export async function updateAhpPairwise(updatesOrPayload) {
  const body = Array.isArray(updatesOrPayload)
    ? { updates: updatesOrPayload }
    : updatesOrPayload;
  const { data } = await apiClient.put('/ahp/pairwise', body);
  return data;
}

// --- SPK Method Calculations (Phase 2: Design) ---

export async function getSaw() {
  const { data } = await apiClient.get('/calc/saw');
  return data;
}

export async function getWp() {
  const { data } = await apiClient.get('/calc/wp');
  return data;
}

export async function getTopsis() {
  const { data } = await apiClient.get('/calc/topsis');
  return data;
}

export async function getAhpTopsis() {
  const { data } = await apiClient.get('/calc/ahp-topsis');
  return data;
}

// --- Comparison, Sensitivity & Rank Reversal (Phase 3: Choice) ---

export async function getComparison() {
  const { data } = await apiClient.get('/comparison');
  return data;
}

export async function getScenarios() {
  const { data } = await apiClient.get('/comparison/scenarios');
  return data;
}

export async function runSensitivity(payload) {
  const { data } = await apiClient.post('/comparison/sensitivity', payload);
  return data;
}

export async function runRankReversal(excludedCodeOrPayload = 'A05') {
  const body =
    typeof excludedCodeOrPayload === 'string'
      ? { excluded_code: excludedCodeOrPayload }
      : excludedCodeOrPayload;
  const { data } = await apiClient.post('/comparison/rank-reversal', body);
  return data;
}

// --- Conclusion, Roadmap & QA Export (Phase 4: Implementation) ---

export async function getConclusion(method = 'AHP-TOPSIS') {
  const { data } = await apiClient.get('/conclusion', {
    params: { method },
  });
  return data;
}

export async function updateConclusion(payload) {
  const { data } = await apiClient.put('/conclusion', payload);
  return data;
}

export const exportQaCsvUrl = `${API_BASE_URL}/qa/export`;

export async function downloadQaCsv() {
  const response = await apiClient.get('/qa/export', {
    responseType: 'blob',
  });
  triggerBlobDownload(response.data, 'warungin_qa_checklist_234.csv');
}

function triggerBlobDownload(blobData, filename) {
  const url = window.URL.createObjectURL(new Blob([blobData]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default apiClient;
