import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { RiCloseLine, RiImageAddLine, RiPlayListFill } from "react-icons/ri";
import { loadPlaylists } from "../../hooks/useAudioBridge";
import { addToast } from "../Toast/Toast";
import styles from "./PlaylistModal.module.css";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function PlaylistModal({ open, onClose }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [imageData, setImageData] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setName("");
    setDescription("");
    setImageData(null);
    setSubmitting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickImage = async () => {
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: "画像", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }],
    });
    if (!selected || typeof selected !== "string") return;
    try {
      // get_artwork_base64 already returns a full "data:<mime>;base64,..." URL
      const dataUrl = await invoke<string>("get_artwork_base64", { path: selected });
      setImageData(dataUrl);
    } catch (e) {
      addToast({ message: `画像の読み込みに失敗しました: ${e}`, type: "error" });
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      nameRef.current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      await invoke("create_playlist", {
        name: name.trim(),
        description: description.trim() || null,
        imageData: imageData ?? null,
      });
      await loadPlaylists();
      addToast({ message: `「${name.trim()}」を作成しました ♪`, type: "success" });
      handleClose();
    } catch (e) {
      addToast({ message: `エラー: ${e}`, type: "error" });
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            className={styles.modal}
            initial={{ opacity: 0, scale: 0.85, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 24 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalTitle}>
                <RiPlayListFill className={styles.modalTitleIcon} />
                <span>プレイリストを作成</span>
              </div>
              <motion.button
                className={styles.closeBtn}
                onClick={handleClose}
                whileHover={{ scale: 1.15, rotate: 90 }}
                whileTap={{ scale: 0.9 }}
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
              >
                <RiCloseLine />
              </motion.button>
            </div>

            <div className={styles.body}>
              {/* image picker */}
              <div className={styles.imageSection}>
                <motion.button
                  className={styles.imagePicker}
                  onClick={pickImage}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  {imageData ? (
                    <img src={imageData} alt="cover" className={styles.imagePreview} />
                  ) : (
                    <div className={styles.imagePlaceholder}>
                      <RiImageAddLine className={styles.imagePlaceholderIcon} />
                      <span>カバー画像</span>
                    </div>
                  )}
                </motion.button>
              </div>

              {/* fields */}
              <div className={styles.fields}>
                <div className={styles.field}>
                  <label className={styles.label}>タイトル *</label>
                  <input
                    ref={nameRef}
                    type="text"
                    className={styles.input}
                    placeholder="プレイリスト名..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                    autoFocus
                  />
                </div>
                <div className={styles.field}>
                  <label className={styles.label}>説明</label>
                  <textarea
                    className={styles.textarea}
                    placeholder="プレイリストの説明（任意）..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                  />
                </div>
              </div>
            </div>

            <div className={styles.footer}>
              <motion.button
                className={styles.cancelBtn}
                onClick={handleClose}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                キャンセル
              </motion.button>
              <motion.button
                className={styles.submitBtn}
                onClick={handleSubmit}
                disabled={!name.trim() || submitting}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                {submitting ? "作成中..." : "作成 ♥"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
