import { t as translate } from "../i18n";
import { useEffect, useState } from "react";
import { dismissToast, subscribeToasts, type ToastItem } from "../toast";
import { IconClose } from "../icons";

export function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => subscribeToasts(setItems), []);

  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`} onClick={() => dismissToast(t.id)}>
          <span className="toast-msg">{t.message}</span>
          <button className="icon-btn toast-close" title={translate("Cerrar")}>
            <IconClose />
          </button>
        </div>
      ))}
    </div>
  );
}
