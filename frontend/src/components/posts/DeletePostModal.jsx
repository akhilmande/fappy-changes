import { createPortal } from "react-dom";
import { FiTrash2 } from "react-icons/fi";

/**
 * Confirmation modal for permanently deleting a creator's own post.
 * Rendered via portal to document.body so card overflow/transforms cannot clip it.
 */
function DeletePostModal({ isOpen, deleting, onCancel, onConfirm }) {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={() => !deleting && onCancel()}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
            <FiTrash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Delete Post?
            </h3>
            <p className="text-xs text-[var(--muted-text)]">
              This will permanently remove your post and its media.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--muted-text)] hover:bg-[var(--surface-soft)] transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition cursor-pointer disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete Permanently"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default DeletePostModal;
