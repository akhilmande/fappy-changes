import { useEffect } from "react";
import { FiX } from "react-icons/fi";
import HomeComposer from "./HomeComposer";

function CreatePostModal({ isOpen, onClose, onPostCreated }) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-xl rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--border-main)]">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">
            Create New Post
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <HomeComposer
          inline={false}
          onPostCreated={(post) => {
            if (onPostCreated) onPostCreated(post);
            onClose();
          }}
        />
      </div>
    </div>
  );
}

export default CreatePostModal;
