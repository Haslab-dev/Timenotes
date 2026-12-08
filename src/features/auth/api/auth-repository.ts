import { d1Api } from '@/lib/api/d1-client'
import type { AuthResponse, LoginRequest, SignupRequest, User } from '@/lib/types'

interface ApiUser {
  id: string
  email: string
  name: string
  createdAt?: string
  updatedAt?: string
}

function mapUser(u: ApiUser): User {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
    updatedAt: u.updatedAt ? new Date(u.updatedAt) : new Date(),
  }
}

class D1AuthRepository {
  async signup(data: SignupRequest): Promise<AuthResponse> {
    const res = await d1Api.post<{ user: ApiUser; token: string }>('/auth/register', data)
    const user = mapUser(res.user)
    return {
      user,
      token: res.token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    }
  }

  async login(data: LoginRequest): Promise<AuthResponse> {
    const res = await d1Api.post<{ user: ApiUser; token: string }>('/auth/login', data)
    const user = mapUser(res.user)
    return {
      user,
      token: res.token,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    }
  }

  async logout(): Promise<void> {
    await d1Api.post('/auth/logout')
  }

  async getCurrentUser(): Promise<User | null> {
    try {
      const res = await d1Api.get<{ user: ApiUser }>('/auth/me')
      return res.user ? mapUser(res.user) : null
    } catch {
      return null
    }
  }
}

export const authRepository = new D1AuthRepository()
