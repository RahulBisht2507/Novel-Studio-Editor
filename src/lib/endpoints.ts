export const API_ENDPOINTS = {
  auth: {
    login: "/api/auth/login",
    register: "/api/auth/register",
    logout: "/api/auth/logout",
    me: "/api/auth/me",
    verifyOtp: "/api/auth/verify-otp",
    resendOtp: "/api/auth/resend-otp",
    forgotPassword: "/api/auth/forgot-password",
    resetPassword: "/api/auth/reset-password",
  },
  novels: {
    list: "/api/novels",
    byId: (novelId: string) => `/api/novels/${encodeURIComponent(novelId)}`,
    chapters: (novelId: string) => `/api/novels/${encodeURIComponent(novelId)}/chapters`,
    reorderChapters: (novelId: string) =>
      `/api/novels/${encodeURIComponent(novelId)}/chapters/reorder`,
    lore: (novelId: string) => `/api/novels/${encodeURIComponent(novelId)}/lore`,
    search: (novelId: string, query: string) =>
      `/api/novels/${encodeURIComponent(novelId)}/search?q=${encodeURIComponent(query)}`,
    import: (novelId: string) => `/api/novels/${encodeURIComponent(novelId)}/import`,
    export: (novelId: string, format: string) =>
      `/api/novels/${encodeURIComponent(novelId)}/export?format=${encodeURIComponent(format)}`,
    aiChat: (novelId: string, sessionId?: string) => {
      const base = `/api/novels/${encodeURIComponent(novelId)}/ai-chat`;
      return sessionId ? `${base}?sessionId=${encodeURIComponent(sessionId)}` : base;
    },
    embeddings: (novelId: string) => `/api/novels/${encodeURIComponent(novelId)}/embeddings`,
  },
  chapters: {
    byId: (chapterId: string) => `/api/chapters/${encodeURIComponent(chapterId)}`,
    revisions: (chapterId: string) => `/api/chapters/${encodeURIComponent(chapterId)}/revisions`,
    restoreRevision: (chapterId: string, revId: string) =>
      `/api/chapters/${encodeURIComponent(chapterId)}/revisions/${encodeURIComponent(revId)}/restore`,
    export: (chapterId: string, format: string) =>
      `/api/chapters/${encodeURIComponent(chapterId)}/export?format=${encodeURIComponent(format)}`,
  },
  lore: {
    byId: (loreId: string) => `/api/lore/${encodeURIComponent(loreId)}`,
  },
  upload: "/api/upload",
  ai: {
    chat: "/api/ai/chat",
    settings: "/api/ai/settings",
  },
} as const;
