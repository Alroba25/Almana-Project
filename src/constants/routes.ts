export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  DASHBOARD: '/dashboard',
  MEDICINES: '/medicines',
  FEEDBACK: '/feedback',
  MEDICINE_NEW: '/medicines/new',
  medicineDetail: (id: string) => `/medicines/${encodeURIComponent(id)}`,
  medicineEdit: (id: string) => `/medicines/${encodeURIComponent(id)}/edit`,
  medicineQr: (id: string) => `/medicines/${encodeURIComponent(id)}/qr`,
  publicMedicine: (qrToken: string) => `/medicine/${encodeURIComponent(qrToken)}`,
} as const;
