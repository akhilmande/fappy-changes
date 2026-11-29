
function AvatarUploadPreview({ previewUrl, busy = false, busyLabel = "Uploading…" }) {
  if (!previewUrl) return null;
  return (
    <div
      className="avatar-upload-preview"
      style={{
        position: "relative",
        width: 96,
        height: 96,
        marginTop: 10,
        borderRadius: "50%",
        overflow: "hidden",
        border: "2px solid var(--border-main)",
      }}
    >
      <img
        src={previewUrl}
        alt="Selected image preview"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
          opacity: busy ? 0.5 : 1,
          transition: "opacity 0.2s ease",
        }}
      />
      {busy && (
        <div
          aria-live="polite"
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0, 0, 0, 0.42)",
            color: "#fff",
            fontSize: "0.72rem",
            fontWeight: 600,
            textAlign: "center",
            padding: 8,
            lineHeight: 1.25,
          }}
        >
          {busyLabel}
        </div>
      )}
    </div>
  );
}

export default AvatarUploadPreview;
