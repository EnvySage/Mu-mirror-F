import request from './request'

const dayPath = date => '/discipline/days/' + encodeURIComponent(date)
const itemPath = (date, id) => dayPath(date) + '/items/' + encodeURIComponent(id)

export const getDisciplineDay = (date, signal) => request.get(dayPath(date), { signal })
export const getDisciplineBrief = (start, end, signal) => request.get('/discipline/brief', { params: { start, end }, signal })
export const createDisciplineItem = body => request.post('/discipline/items', body)
export const changeDisciplineItem = (date, id, body) => request.patch(itemPath(date, id), body)
export const setDisciplineCompletion = (date, id, body) => request.put(itemPath(date, id) + '/completion', body)
