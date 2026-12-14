// Valores públicos (a chave do Supabase é a "publishable", feita para ficar no navegador).
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://ykbpkhsrxtnnisnorwhd.supabase.co';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_Txki7crNaFMuqseK9G6JKw_aR4TsulA';
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? 'BNFlSUwprkuroPvuJl4dfqHvur6LdPdSMQa5EJMEpQC1m09aBzflvgE89gSo8_JvG5b9JBiO5dwLPlSEX2HH6bA';

export const FARM_REFRESH_MS = 60_000;
