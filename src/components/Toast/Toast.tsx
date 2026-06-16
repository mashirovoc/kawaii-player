import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import pieceImg from "../../assets/chara/piece.png";
import styles from "./Toast.module.css";

interface ToastMessage {
  id: string;
  message: string;
  type?: "success" | "info" | "error";
}

let addToastFn: ((msg: Omit<ToastMessage, "id">) => void) | null = null;

export function addToast(msg: Omit<ToastMessage, "id">) {
  addToastFn?.(msg);
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    addToastFn = (msg) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((prev) => [...prev, { ...msg, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    };
    return () => { addToastFn = null; };
  }, []);

  return (
    <div className={styles.container}>
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`${styles.toast} ${toast.type ? styles[toast.type] : ""}`}
            initial={{ opacity: 0, y: 40, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 340, damping: 24 }}
          >
            <img src={pieceImg} alt="" className={styles.charaIcon} />
            <p className={styles.msg}>{toast.message}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
