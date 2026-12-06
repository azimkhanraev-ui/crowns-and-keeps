import { signal } from '@preact/signals';

export const toast = signal<{ key: string; params?: Record<string, string | number>; id: number } | null>(
  null,
);
let toastId = 0;

/** Короткое сообщение внизу экрана на 3,5 с */
export function showToast(key: string, params?: Record<string, string | number>): void {
  const id = ++toastId;
  toast.value = { key, params, id };
  setTimeout(() => {
    if (toast.value?.id === id) toast.value = null;
  }, 3500);
}
