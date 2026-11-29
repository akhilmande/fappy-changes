import { useState, useEffect } from "react";
import { FiCheck, FiCopy, FiShare2, FiX } from "react-icons/fi";
import { useDispatch } from "react-redux";
import { toastShown } from "../../features/ui/toastSlice";

function ShareModal({ isOpen, onClose, title = "Share Content", url }) {
  const dispatch = useDispatch();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      return;
    }

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shareUrl = url || window.location.href;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        // Fallback for older browsers / insecure context
        const input = document.createElement("input");
        input.value = shareUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }

      setCopied(true);
      dispatch(toastShown({ type: "success", message: "Link copied to clipboard!" }));
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      dispatch(toastShown({ type: "error", message: "Failed to copy link." }));
    }
  };

  const handleTwitterShare = () => {
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        `Check out this creator on Fappy: ${shareUrl}`
      )}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleWhatsAppShare = () => {
    window.open(
      `https://api.whatsapp.com/send?text=${encodeURIComponent(
        `Check out this on Fappy: ${shareUrl}`
      )}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-[var(--muted-text)] hover:text-white hover:bg-[var(--surface-soft)] transition"
          aria-label="Close"
        >
          <FiX className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <FiShare2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-[var(--text-primary)]">
              {title}
            </h3>
            <span className="text-xs text-[var(--muted-text)]">
              Share this with friends or on social media
            </span>
          </div>
        </div>

        {/* Copy Link Input Bar */}
        <div className="flex items-center gap-2 p-1.5 rounded-xl border border-[var(--border-input)] bg-[var(--surface-input)] mb-6">
          <input
            type="text"
            readOnly
            value={shareUrl}
            className="bg-transparent border-none text-xs text-[var(--input-text)] pl-3 pr-2 py-2 grow focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className={`btn text-xs font-semibold px-4 py-2 rounded-lg transition flex items-center gap-1.5 shrink-0 ${
              copied
                ? "bg-emerald-600 text-white"
                : "primary"
            }`}
          >
            {copied ? (
              <>
                <FiCheck className="w-4 h-4" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <FiCopy className="w-4 h-4" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>

        {/* Quick Social Share Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleTwitterShare}
            className="btn secondary py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-main)] hover:border-purple-400 transition flex items-center justify-center gap-2"
          >
            <span>Share on X / Twitter</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="btn secondary py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-main)] hover:border-emerald-400 transition flex items-center justify-center gap-2"
          >
            <span>Share on WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ShareModal;
