export type ToastKind = "info" | "success" | "error";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

let items: ToastItem[] = [];
let seq = 0;
let listeners: Array<(items: ToastItem[]) => void> = [];

function emit() {
  for (const fn of listeners) fn(items);
}

export function subscribeToasts(fn: (items: ToastItem[]) => void): () => void {
  listeners.push(fn);
  fn(items);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export function notify(message: string, kind: ToastKind = "info") {
  const id = ++seq;
  items = [...items.slice(-4), { id, kind, message }];
  emit();
  window.setTimeout(() => dismissToast(id), kind === "error" ? 7000 : 3500);
}
