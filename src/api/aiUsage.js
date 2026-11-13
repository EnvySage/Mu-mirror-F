import request from './request'

export const aiUsageApi = {
  summary: params => request.get('/ai-usage/summary', { params }).then(result => result.data),
  tasks: params => request.get('/ai-usage/tasks', { params }).then(result => result.data),
  detail: id => request.get(`/ai-usage/tasks/${encodeURIComponent(id)}`).then(result => result.data),
}
