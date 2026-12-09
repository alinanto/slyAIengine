// Shared UI constants/helpers (kept out of component files for react-refresh).
export const DETECTIVE_COLORS = ['#1f6feb', '#8e44ad', '#e67e22', '#16a085', '#e84393', '#7f8c8d']
export const MRX_COLOR = '#111'
export const playerName = (index) => (index === 0 ? 'Mr X' : `Detective ${index}`)
export const playerColor = (index) => (index === 0 ? MRX_COLOR : DETECTIVE_COLORS[(index - 1) % DETECTIVE_COLORS.length])
