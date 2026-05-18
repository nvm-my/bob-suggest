import axios, { AxiosInstance, AxiosError } from 'axios';
import { useAuthStore } from '../store/authStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const { accessToken } = useAuthStore.getState();
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as any;

    // If error is 401 and we haven't tried to refresh yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const { refreshToken } = useAuthStore.getState();
        
        if (!refreshToken) {
          throw new Error('No refresh token');
        }

        // Try to refresh token
        const response = await axios.post(`${API_URL}/auth/refresh`, {
          refreshToken,
        });

        const { accessToken: newAccessToken, refreshToken: newRefreshToken } = response.data.data;

        // Update tokens in store
        const { user } = useAuthStore.getState();
        if (user) {
          useAuthStore.getState().setAuth(user, newAccessToken, newRefreshToken);
        }

        // Retry original request with new token
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        // Refresh failed, clear auth and redirect to login
        useAuthStore.getState().clearAuth();
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// API methods
export const authApi = {
  register: (data: {
    username: string;
    email: string;
    password: string;
    userType: string;
    firstName?: string;
    lastName?: string;
  }) => api.post('/auth/register', data),

  login: (data: { username: string; password: string }) =>
    api.post('/auth/login', data),

  logout: () => api.post('/auth/logout'),

  getCurrentUser: () => api.get('/auth/me'),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post('/auth/change-password', data),
};

export const instrumentsApi = {
  getInstruments: (params?: {
    search?: string;
    exchange?: string;
    type?: string;
    sector?: string;
    page?: number;
    limit?: number;
  }) => api.get('/instruments', { params }),

  searchInstruments: (query: string, limit?: number) =>
    api.get('/instruments/search', { params: { q: query, limit } }),

  getInstrumentById: (id: number) => api.get(`/instruments/${id}`),

  getInstrumentBySymbol: (symbol: string, exchange?: string) =>
    api.get(`/instruments/symbol/${symbol}`, { params: { exchange } }),
};

export const ordersApi = {
  createOrder: (data: {
    accountId: number;
    instrumentId: number;
    orderType: string;
    side: string;
    quantity: number;
    price?: number;
    stopPrice?: number;
    limitPrice?: number;
    timeInForce?: string;
    notes?: string;
  }) => api.post('/orders', data),

  getOrders: (params?: {
    accountId?: number;
    status?: string;
    instrumentId?: number;
    page?: number;
    limit?: number;
  }) => api.get('/orders', { params }),

  getOrderById: (id: number) => api.get(`/orders/${id}`),

  cancelOrder: (id: number) => api.put(`/orders/${id}/cancel`),

  getOrderExecutions: (id: number) => api.get(`/orders/${id}/executions`),
};

export const accountsApi = {
  getAccounts: () => api.get('/accounts'),

  getAccountById: (id: number) => api.get(`/accounts/${id}`),

  getAccountPositions: (id: number) => api.get(`/accounts/${id}/positions`),

  getAccountTransactions: (id: number, params?: { page?: number; limit?: number }) =>
    api.get(`/accounts/${id}/transactions`, { params }),

  getAccountPerformance: (id: number) => api.get(`/accounts/${id}/performance`),
};

export const marketDataApi = {
  getQuote: (symbol: string, exchange?: string) =>
    api.get(`/market-data/quote/${symbol}`, { params: { exchange } }),

  getQuotes: (symbols: string[]) =>
    api.get('/market-data/quotes', { params: { symbols: symbols.join(',') } }),

  getHistoricalData: (
    symbol: string,
    params?: {
      interval?: string;
      from?: string;
      to?: string;
      limit?: number;
    }
  ) => api.get(`/market-data/history/${symbol}`, { params }),

  getTopMovers: (type?: 'gainers' | 'losers' | 'active', limit?: number) =>
    api.get('/market-data/movers', { params: { type, limit } }),
};

export const watchlistsApi = {
  getWatchlists: () => api.get('/watchlists'),

  createWatchlist: (data: {
    name: string;
    description?: string;
    isDefault?: boolean;
  }) => api.post('/watchlists', data),

  getWatchlistById: (id: number) => api.get(`/watchlists/${id}`),

  updateWatchlist: (
    id: number,
    data: {
      name?: string;
      description?: string;
      isDefault?: boolean;
    }
  ) => api.put(`/watchlists/${id}`, data),

  deleteWatchlist: (id: number) => api.delete(`/watchlists/${id}`),

  addInstrument: (id: number, data: { instrumentId: number; notes?: string }) =>
    api.post(`/watchlists/${id}/instruments`, data),

  removeInstrument: (id: number, instrumentId: number) =>
    api.delete(`/watchlists/${id}/instruments/${instrumentId}`),
};

export const usersApi = {
  getProfile: () => api.get('/users/profile'),

  updateProfile: (data: {
    firstName?: string;
    lastName?: string;
    phone?: string;
    countryCode?: string;
  }) => api.put('/users/profile', data),

  getSettings: () => api.get('/users/settings'),

  updateSettings: (data: any) => api.put('/users/settings', data),
};

export default api;
