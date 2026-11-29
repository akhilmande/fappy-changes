import { useState, useRef, useEffect } from "react";
import { FiSend } from "react-icons/fi";

// Redesigned modern text input area for composing and sending a DM.
// Calls onSend(body) and onTyping(isTyping) — preserves existing messaging contracts.
function MessageComposer({ onSend, onTyping, disabled, starterText = "", onStarterCleared }) {
  const [text, setText] = useState("");
  const textareaRef = useRef(null);
  const typingTimerRef = useRef(null);

  useEffect(() => {
    if (starterText) {
      setText(starterText);
      if (onStarterCleared) onStarterCleared();
      // Auto-focus the input when a starter is clicked
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          textareaRef.current.selectionStart = textareaRef.current.value.length;
          textareaRef.current.selectionEnd = textareaRef.current.value.length;
        }
      }, 50);
    }
  }, [starterText, onStarterCleared]);

  // Dynamically auto-size textarea height to match user input
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, 120);
    el.style.height = `${nextHeight}px`;
  }, [text]);

  const handleChange = (e) => {
    const value = e.target.value;
    setText(value);

    if (onTyping) {
      onTyping(true);
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => onTyping(false), 2000);
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    onSend(trimmed);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    if (onTyping) {
      clearTimeout(typingTimerRef.current);
      onTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const canSend = text.trim().length > 0 && !disabled;

  return (
    <footer className="dm-composer-footer p-3 sm:p-4 bg-[var(--surface-main)] border-t border-[var(--border-main)] shrink-0">
      <form
        onSubmit={handleSubmit}
        className="dm-composer-form flex items-end gap-2 sm:gap-3 bg-[var(--surface-soft)] border border-[var(--border-main)] focus-within:border-purple-500 focus-within:ring-2 focus-within:ring-purple-500/20 rounded-2xl p-1.5 sm:p-2 transition-all shadow-2xs"
      >
        <textarea
          ref={textareaRef}
          className="dm-composer-textarea flex-1 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--muted-text)] text-sm sm:text-base outline-none resize-none px-3 py-2 min-h-[40px] max-h-[120px] leading-relaxed scrollbar-thin"
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Type a message… (Press Enter to send)"
          rows={1}
          maxLength={2000}
          disabled={disabled}
        />

        <button
          type="submit"
          className="dm-composer-submit inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm text-white bg-purple-600 hover:bg-purple-700 active:scale-95 disabled:opacity-40 disabled:hover:bg-purple-600 disabled:active:scale-100 disabled:cursor-not-allowed transition-all shadow-sm shadow-purple-500/20 shrink-0 cursor-pointer"
          disabled={!canSend}
          title="Send message"
        >
          <FiSend className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </footer>
  );
}

export default MessageComposer;
