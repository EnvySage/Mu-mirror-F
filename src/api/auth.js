import request from './request'

/**
 * 用户注册
 * @param {{ username: string, password: string }} data
 * @returns {Promise<{ code: number, data: { id: string, username: string, createdAt: string } }>}
 */
export function register(data) {
  return request.post('/auth/register', data, { skipAuthHeader: true })
}

/**
 * 用户登录
 * @param {{ username: string, password: string }} data
 * @returns {Promise<{ code: number, data: { token: string, token_type: string, expires_in: number, user: { id: string, username: string, created_at: string } } }>}
 */
export function login(data) {
  return request.post('/auth/login', data, { skipAuthHeader: true, skipAuthRedirect: true })
}

/**
 * 检查认证状态
 * @returns {Promise<{ code: number, data: string }>}
 */
export function getStatus() {
  return request.get('/auth/status')
}

/**
 * 获取当前用户信息
 * @returns {Promise<{ code: number, data: { id: string, username: string, createdAt: string } }>}
 */
export function getMe() {
  return request.get('/auth/me')
}
