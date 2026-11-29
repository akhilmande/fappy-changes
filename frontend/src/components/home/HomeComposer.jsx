import { useState, useRef, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiImage,
  FiVideo,
  FiBarChart2,
  FiGlobe,
  FiLock,
  FiX,
  FiTag,
  FiPlus,
  FiTrash2,
  FiSend,
  FiPlay,
  FiCheck,
  FiUploadCloud,
} from "react-icons/fi";
import { postsApi, creatorApi } from "../../api/client";
import { toastShown } from "../../features/ui/toastSlice";
import { validatePostMedia, isVideoFile, ALLOWED_MEDIA_ACCEPT } from "../../utils/postMediaFile";

const VIS = {
  PUBLIC: "PUBLIC",
  SUBSCRIBERS: "SUBSCRIBERS",
};

// Available Creator Media Vault videos for selection
const VAULT_VIDEOS = [
  {
    id: "vault-vid-1",
    title: "Behind The Scenes: Perfect Set Island Tour",
    description: "Exclusive 4K behind-the-scenes walkthrough touring the island backdrop and setup.",
    duration: "2:45",
    resolution: "4K UHD",
    category: "Behind the Scenes",
    thumbnail: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80",
    videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    tags: ["behindthescenes", "islandlife"],
  },
  {
    id: "vault-vid-2",
    title: "Astronaut Flight Training & Zero-Gravity Prep",
    description: "Full crash course in astronaut training and zero-gravity testing session.",
    duration: "3:30",
    resolution: "1080p HD",
    category: "Exclusive Training",
    thumbnail: "https://images.unsplash.com/photo-1517976487507-5b3b4b448d61?auto=format&fit=crop&w=800&q=80",
    videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    tags: ["space", "training"],
  },
  {
    id: "vault-vid-3",
    title: "Live Acoustic Set & Fan Q&A Highlights",
    description: "VIP weekend livestream acoustic set, stems walkthrough, and live Q&A.",
    duration: "4:15",
    resolution: "1080p HD",
    category: "Music & Live",
    thumbnail: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80",
    videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    tags: ["live", "music", "acoustic"],
  },
  {
    id: "vault-vid-4",
    title: "Daily Workout Routine & Customized Coaching Drop",
    description: "High-intensity conditioning breakdown, meal plan drops, and 1:1 coaching teaser.",
    duration: "1:55",
    resolution: "1080p HD",
    category: "Fitness & Health",
    thumbnail: "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=800&q=80",
    videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    tags: ["fitness", "workout"],
  },
];

function HomeComposer({ onPostCreated, inline = true }) {
  const dispatch = useDispatch();
  const { user, token } = useSelector((state) => state.auth);
  const isCreator = user?.role?.toLowerCase() === "creator";

  const [creatorProfile, setCreatorProfile] = useState(null);
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState(VIS.PUBLIC);
  const [tags, setTags] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Vault Video Selection state
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [vaultTab, setVaultTab] = useState("upload"); // 'upload' | 'drops' | 'custom'
  const [selectedVaultVideo, setSelectedVaultVideo] = useState(null);
  const [customVideoUrl, setCustomVideoUrl] = useState("");

  // Poll state
  const [showPollBuilder, setShowPollBuilder] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);

  const fileInputRef = useRef(null);
  const videoFileInputRef = useRef(null);
  const dragCounter = useRef(0);

  // Load creator profile if logged-in user is a creator
  useEffect(() => {
    if (!token || !isCreator) return;
    creatorApi
      .me(token)
      .then((res) => {
        if (res.data?.data) {
          setCreatorProfile(res.data.data);
        }
      })
      .catch(() => {});
  }, [token, isCreator]);

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(mediaFile);
    setMediaPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [mediaFile]);

  const processSelectedFile = (file) => {
    if (!file) return;

    const errorMsg = validatePostMedia(file);
    if (errorMsg) {
      dispatch(toastShown({ type: "error", message: errorMsg }));
      return;
    }

    const isVideo = isVideoFile(file);
    console.log("[Media Selected]", {
      fileName: file.name,
      fileType: file.type || "unknown",
      fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      isVideo,
    });

    setMediaFile(file);
    setSelectedVaultVideo(null);
    setShowVaultModal(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (file) {
      processSelectedFile(file);
    }
    // reset input value so re-selecting identical file works
    if (e.target) e.target.value = "";
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.dataTransfer.dropEffect = "copy";
    } catch {}
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragging(false);

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      processSelectedFile(files[0]);
    }
  };

  const removeMedia = () => {
    setMediaFile(null);
    setMediaPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (videoFileInputRef.current) videoFileInputRef.current.value = "";
  };

  const handleSelectVaultVideo = (vid) => {
    setSelectedVaultVideo(vid);
    setShowVaultModal(false);
    // Clear any manual file attachment so vault video is the primary drop
    setMediaFile(null);
    setMediaPreview(null);

    // Auto-suggest tags if empty
    if (!tags && vid.tags?.length) {
      setTags(vid.tags.join(", "));
      setShowTagInput(true);
    }

    dispatch(
      toastShown({
        type: "success",
        message: `Attached "${vid.title}" from Creator Media Vault`,
      })
    );
  };

  const handleAttachCustomVideo = () => {
    if (!customVideoUrl.trim()) return;
    const customVid = {
      id: `custom-vid-${Date.now()}`,
      title: "Custom Video Drop",
      description: "Creator stream or external drop link",
      duration: "Video Link",
      resolution: "HD",
      category: "Video Link",
      thumbnail: null,
      videoUrl: customVideoUrl.trim(),
      tags: ["video"],
    };
    setSelectedVaultVideo(customVid);
    setShowVaultModal(false);
    setCustomVideoUrl("");
    dispatch(toastShown({ type: "success", message: "Video link attached to post" }));
  };

  const handleAddPollOption = () => {
    if (pollOptions.length < 5) {
      setPollOptions((prev) => [...prev, ""]);
    }
  };

  const handlePollOptionChange = (idx, val) => {
    setPollOptions((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleRemovePollOption = (idx) => {
    if (pollOptions.length > 2) {
      setPollOptions((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (submitting) return;

    if (!isCreator) {
      dispatch(
        toastShown({
          type: "info",
          message: "Publishing feed posts is available for Creator accounts. Switch or update your role to post!",
        })
      );
      return;
    }

    let finalCaption = caption.trim();

    // If a vault video is attached and caption is empty, prefill caption with video title
    if (!finalCaption && selectedVaultVideo) {
      finalCaption = selectedVaultVideo.title;
    }

    // If poll is active and valid, format poll into caption
    if (showPollBuilder && pollQuestion.trim()) {
      const validOptions = pollOptions.filter((opt) => opt.trim());
      if (validOptions.length >= 2) {
        const pollText = `\n\n📊 POLL: ${pollQuestion.trim()}\n${validOptions
          .map((opt, i) => `${i + 1}. [ ] ${opt.trim()}`)
          .join("\n")}`;
        finalCaption = finalCaption ? `${finalCaption}\n${pollText}` : pollText.trim();
      }
    }

    if (!finalCaption && !mediaFile && !selectedVaultVideo) {
      dispatch(toastShown({ type: "error", message: "Please add a caption, photo, or video." }));
      return;
    }

    setSubmitting(true);
    try {
      let uploadMedia = mediaFile;

      // If no image was manually attached but a vault video has a thumbnail, convert thumbnail to File
      if (!uploadMedia && selectedVaultVideo?.thumbnail) {
        try {
          const res = await fetch(selectedVaultVideo.thumbnail);
          const blob = await res.blob();
          uploadMedia = new File([blob], "vault_thumbnail.jpg", { type: "image/jpeg" });
        } catch {
          // Continue with caption-only post
        }
      }

      // Safe console diagnostics (Requirement #7)
      if (uploadMedia) {
        console.log("[Post Upload] Sending media payload:", {
          fileName: uploadMedia.name,
          fileType: uploadMedia.type || "unknown",
          fileSize: `${(uploadMedia.size / (1024 * 1024)).toFixed(2)} MB`,
          endpoint: "/posts",
        });
      }

      const response = await postsApi.create(token, {
        caption: finalCaption,
        visibility,
        tags: tags.trim(),
        media: uploadMedia,
        file: uploadMedia,
      });

      console.log("[Post Upload] Response received:", {
        status: response.status,
        postId: response.data?.data?.id,
        mediaType: response.data?.data?.mediaType,
      });

      // Save attached vault video in localStorage so it persists across refreshes
      if (selectedVaultVideo && response.data?.data?.id) {
        try {
          const stored = JSON.parse(
            localStorage.getItem("fappy_post_videos") ||
            localStorage.getItem("zenvio_post_videos") ||
            "{}"
          );
          stored[response.data.data.id] = selectedVaultVideo;
          localStorage.setItem("fappy_post_videos", JSON.stringify(stored));
        } catch {}
      }

      const isPostVideo = Boolean(
        selectedVaultVideo ||
        response.data?.data?.mediaType === "VIDEO" ||
        (uploadMedia && isVideoFile(uploadMedia))
      );

      const postWithVideo = {
        ...response.data?.data,
        videoUrl:
          selectedVaultVideo?.videoUrl ||
          (response.data?.data?.mediaType === "VIDEO" ? response.data?.data?.mediaUrl : null) ||
          (isPostVideo ? response.data?.data?.mediaUrl : null),
        mediaUrl: selectedVaultVideo?.videoUrl || response.data?.data?.mediaUrl,
        thumbnailUrl: selectedVaultVideo?.thumbnail || (!isPostVideo && uploadMedia ? response.data?.data?.mediaUrl : undefined),
        hasPlayBtn: isPostVideo,
        badgeTitle: selectedVaultVideo ? "VIDEO DROP" : (isPostVideo ? "VIDEO" : undefined),
        badgeSub: selectedVaultVideo?.title,
        selectedVaultVideo,
      };

      // Reset composer
      setCaption("");
      setTags("");
      setShowTagInput(false);
      removeMedia();
      setSelectedVaultVideo(null);
      setShowPollBuilder(false);
      setPollQuestion("");
      setPollOptions(["", ""]);
      setVisibility(VIS.PUBLIC);

      if (onPostCreated && response.data?.data) {
        onPostCreated(postWithVideo);
      }
      dispatch(
        toastShown({
          type: "success",
          message: isPostVideo ? "Video post published successfully!" : "Post published successfully!",
        })
      );
    } catch (err) {
      console.error("[Post Upload] Request failed:", {
        status: err.response?.status,
        message: err.response?.data?.message || err.message,
        endpoint: "/posts",
      });
      dispatch(
        toastShown({
          type: "error",
          message: err.response?.data?.message || err.message || "Could not publish post. Please try again.",
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Resolve display name and avatar accurately
  const displayName = creatorProfile?.name || user?.name || "Creator";
  const displayHandle = `@${displayName.toLowerCase().replace(/[^a-z0-9]/g, "")}`;

  let userAvatar =
    creatorProfile?.profilePicture ||
    user?.avatarUrl ||
    user?.profilePicture ||
    user?.avatar;

  if (userAvatar && userAvatar.includes("name=Creator") && displayName) {
    userAvatar = userAvatar.replace("name=Creator", `name=${encodeURIComponent(displayName)}`);
  }

  if (!userAvatar) {
    userAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
      displayName
    )}&background=7c3aed&color=fff&size=100`;
  }

  return (
    <div
      className={`relative rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] p-4 sm:p-5 shadow-xs transition hover:border-[var(--border-main)]/90 ${
        inline ? "mb-6" : ""
      }`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-40 rounded-3xl bg-purple-950/85 backdrop-blur-xs border-2 border-dashed border-purple-400 flex flex-col items-center justify-center pointer-events-none transition animate-fade-in text-white p-6">
          <FiVideo className="w-12 h-12 mb-3 text-pink-400 animate-bounce" />
          <span className="text-base font-bold">Drop video or photo to upload</span>
          <span className="text-xs text-purple-200 mt-1">Supports MP4, WebM, MOV, JPEG, PNG, WebP up to 100MB</span>
        </div>
      )}

      {/* Top Composer Row: Avatar + User Info + Textarea */}
      <div className="flex items-start gap-3.5">
        <div className="relative shrink-0">
          <img
            src={userAvatar}
            alt={displayName}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover ring-2 ring-purple-500/40 shadow-xs bg-[var(--surface-soft)]"
            onError={(e) => {
              e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                displayName
              )}&background=7c3aed&color=fff`;
            }}
          />
          {isCreator && (
            <span
              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center text-[8px] font-bold ring-1 ring-[var(--surface-main)] shadow-xs"
              title="Verified Creator"
            >
              <FiCheck className="stroke-[3]" />
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          {/* User Name & Handle Details */}
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            <span className="font-bold text-xs sm:text-sm text-[var(--text-primary)] truncate">
              {displayName}
            </span>
            <span className="text-[11px] text-[var(--muted-text)] truncate">
              {displayHandle}
            </span>
            {isCreator ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                Creator
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-500/10 text-[var(--muted-text)]">
                Supporter
              </span>
            )}
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={
              isCreator
                ? "What are you creating today?"
                : "Share your thoughts or support your favorite creators..."
            }
            maxLength={2000}
            rows={caption ? 3 : 2}
            className="w-full bg-transparent text-sm sm:text-base text-[var(--text-primary)] placeholder-[var(--muted-text)] focus:outline-none resize-none leading-relaxed"
          />

          {/* Media Preview Box (Uploaded Photo or Video) */}
          {mediaPreview && (
            <div className="relative rounded-2xl overflow-hidden mt-3 max-h-80 border border-[var(--border-main)] group bg-black/20">
              {isVideoFile(mediaFile) ? (
                <div className="relative w-full bg-black flex flex-col items-center justify-center">
                  <video
                    src={mediaPreview}
                    controls
                    playsInline
                    className="w-full max-h-80 object-contain rounded-2xl"
                  />
                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-pink-600/90 text-white backdrop-blur-xs flex items-center gap-1.5 shadow-md pointer-events-none">
                    <FiVideo className="w-3.5 h-3.5" />
                    <span>LOCAL VIDEO</span>
                    {mediaFile && (
                      <span className="opacity-90 font-mono text-[9px]">
                        • {(mediaFile.size / (1024 * 1024)).toFixed(1)} MB
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <img
                  src={mediaPreview}
                  alt="Upload preview"
                  className="w-full h-auto max-h-80 object-cover"
                />
              )}
              <button
                type="button"
                onClick={removeMedia}
                className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/70 hover:bg-black text-white transition shadow-md cursor-pointer z-10"
                title="Remove media"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Attached Creator Media Vault Video Preview */}
          {selectedVaultVideo && (
            <div className="relative rounded-2xl overflow-hidden mt-3 border border-purple-500/30 bg-purple-950/10 p-3 flex items-center gap-3 group">
              <div className="relative w-24 h-16 sm:w-28 sm:h-18 rounded-xl overflow-hidden bg-black/40 shrink-0">
                {selectedVaultVideo.thumbnail ? (
                  <img
                    src={selectedVaultVideo.thumbnail}
                    alt={selectedVaultVideo.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-purple-400">
                    <FiVideo className="w-6 h-6" />
                  </div>
                )}
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                  <FiPlay className="w-5 h-5 fill-white text-white ml-0.5" />
                </div>
                {selectedVaultVideo.duration && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-black/70 text-white">
                    {selectedVaultVideo.duration}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    VAULT VIDEO
                  </span>
                  {selectedVaultVideo.resolution && (
                    <span className="text-[10px] text-[var(--muted-text)] font-semibold">
                      {selectedVaultVideo.resolution}
                    </span>
                  )}
                </div>
                <h5 className="font-bold text-xs sm:text-sm text-[var(--text-primary)] truncate mt-1">
                  {selectedVaultVideo.title || "Attached Video Drop"}
                </h5>
                <p className="text-[11px] text-[var(--muted-text)] truncate mt-0.5">
                  {selectedVaultVideo.category || "Media Vault"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedVaultVideo(null)}
                className="p-1.5 rounded-full bg-black/60 hover:bg-black text-white transition cursor-pointer self-start"
                title="Remove video"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Poll Builder Box */}
          {showPollBuilder && (
            <div className="mt-3 p-3.5 rounded-2xl bg-[var(--surface-soft)] border border-[var(--border-main)] flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <FiBarChart2 className="w-4 h-4 text-purple-400" />
                  Create a Poll
                </span>
                <button
                  type="button"
                  onClick={() => setShowPollBuilder(false)}
                  className="text-xs text-[var(--muted-text)] hover:text-red-400 transition cursor-pointer"
                >
                  Cancel Poll
                </button>
              </div>

              <input
                type="text"
                placeholder="Ask a question..."
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                maxLength={150}
                className="w-full px-3 py-2 rounded-xl text-xs border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500"
              />

              <div className="flex flex-col gap-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`Option ${idx + 1}`}
                      value={opt}
                      onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                      maxLength={60}
                      className="flex-1 px-3 py-1.5 rounded-xl text-xs border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePollOption(idx)}
                        className="text-[var(--muted-text)] hover:text-red-400 p-1 cursor-pointer"
                        title="Remove option"
                      >
                        <FiTrash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pollOptions.length < 5 && (
                <button
                  type="button"
                  onClick={handleAddPollOption}
                  className="self-start text-[11px] font-bold text-purple-400 hover:text-purple-300 flex items-center gap-1 cursor-pointer pt-1"
                >
                  <FiPlus className="w-3.5 h-3.5" /> Add Option
                </button>
              )}
            </div>
          )}

          {/* Tags Input */}
          {showTagInput && (
            <div className="mt-3 flex items-center gap-2">
              <FiTag className="w-4 h-4 text-purple-400 shrink-0" />
              <input
                type="text"
                placeholder="Tags, comma-separated (e.g. art, music, behindthescenes)"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                maxLength={200}
                className="w-full px-3 py-1.5 rounded-xl text-xs border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* Hidden File Input for Media Upload (Photos or Videos) */}
      <input
        type="file"
        ref={fileInputRef}
        accept={ALLOWED_MEDIA_ACCEPT}
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        type="file"
        ref={videoFileInputRef}
        accept="video/mp4,video/webm,video/quicktime,video/mov"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Divider */}
      <div className="my-3 border-t border-[var(--border-main)]/60" />

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Buttons: Photo, Video, Poll, Tags */}
        <div className="flex items-center gap-1 sm:gap-2">
          {/* Photo Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--muted-text)] hover:text-purple-400 hover:bg-[var(--surface-soft)] transition cursor-pointer"
            title="Attach Photo"
          >
            <FiImage className="w-4 h-4 text-purple-400" />
            <span className="hidden sm:inline">Photo</span>
          </button>

          {/* Video Button — Opens Creator Media Vault */}
          <button
            type="button"
            onClick={() => setShowVaultModal(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedVaultVideo
                ? "bg-pink-500/20 text-pink-300 border border-pink-500/40"
                : "text-[var(--muted-text)] hover:text-pink-400 hover:bg-[var(--surface-soft)]"
            }`}
            title="Select Video from Creator Media Vault"
          >
            <FiVideo className="w-4 h-4 text-pink-400" />
            <span className="hidden sm:inline">
              {selectedVaultVideo ? "Vault Video Added" : "Video"}
            </span>
          </button>

          {/* Poll Button */}
          <button
            type="button"
            onClick={() => setShowPollBuilder((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              showPollBuilder
                ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
                : "text-[var(--muted-text)] hover:text-indigo-400 hover:bg-[var(--surface-soft)]"
            }`}
            title="Create Poll"
          >
            <FiBarChart2 className="w-4 h-4 text-indigo-400" />
            <span className="hidden sm:inline">Poll</span>
          </button>

          {/* Tag Button */}
          <button
            type="button"
            onClick={() => setShowTagInput((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              showTagInput
                ? "bg-purple-600/20 text-purple-300 border border-purple-500/40"
                : "text-[var(--muted-text)] hover:text-emerald-400 hover:bg-[var(--surface-soft)]"
            }`}
            title="Add Hashtags"
          >
            <FiTag className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Tags</span>
          </button>
        </div>

        {/* Right Controls: Audience Toggle + Post Button */}
        <div className="flex items-center gap-2.5">
          {/* Audience Pill */}
          {isCreator && (
            <div className="flex items-center rounded-full bg-[var(--surface-soft)] border border-[var(--border-main)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setVisibility(VIS.PUBLIC)}
                className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 transition cursor-pointer ${
                  visibility === VIS.PUBLIC
                    ? "bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
                title="Visible to everyone"
              >
                <FiGlobe className="w-3 h-3 text-emerald-400" />
                <span className="text-[11px]">Public</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility(VIS.SUBSCRIBERS)}
                className={`px-2.5 py-1 rounded-full font-semibold flex items-center gap-1 transition cursor-pointer ${
                  visibility === VIS.SUBSCRIBERS
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs"
                    : "text-[var(--muted-text)] hover:text-[var(--text-primary)]"
                }`}
                title="Locked for subscribers only"
              >
                <FiLock className="w-3 h-3 text-amber-300" />
                <span className="text-[11px]">Subscribers</span>
              </button>
            </div>
          )}

          {/* Submit Post Button */}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={
              submitting ||
              (!caption.trim() && !mediaFile && !selectedVaultVideo && !pollQuestion.trim())
            }
            className="px-5 py-2 rounded-full text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 shadow-md shadow-purple-600/25 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            <FiSend className="w-3.5 h-3.5" />
            <span>{submitting ? "Posting..." : "Post"}</span>
          </button>
        </div>
      </div>

      {/* Fan Account Reminder */}
      {!isCreator && (
        <div className="mt-3 pt-2 border-t border-[var(--border-main)]/40 flex items-center justify-between text-xs text-[var(--muted-text)]">
          <span>Logged in as Supporter. Want to publish posts & receive tips?</span>
          <Link
            to="/fan/profile"
            className="text-purple-400 hover:underline font-bold text-[11px]"
          >
            Upgrade to Creator →
          </Link>
        </div>
      )}

      {/* Creator Media Vault Selector Modal */}
      {showVaultModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setShowVaultModal(false)}
        >
          <div
            className="relative w-full max-w-2xl rounded-3xl border border-[var(--border-main)] bg-[var(--surface-main)] shadow-2xl p-5 sm:p-6 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-pink-500/10 text-pink-500 flex items-center justify-center">
                  <FiVideo className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)]">
                    Creator Media Vault
                  </h3>
                  <p className="text-xs text-[var(--muted-text)]">
                    Select an existing video from your Media Vault or attach a video link
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVaultModal(false)}
                className="p-1.5 rounded-xl text-[var(--muted-text)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-soft)] transition cursor-pointer"
                aria-label="Close"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Vault Tabs */}
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <button
                type="button"
                onClick={() => setVaultTab("upload")}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  vaultTab === "upload"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
                }`}
              >
                Upload Video
              </button>
              <button
                type="button"
                onClick={() => setVaultTab("drops")}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  vaultTab === "drops"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
                }`}
              >
                Vault Videos ({VAULT_VIDEOS.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultTab("custom")}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  vaultTab === "custom"
                    ? "bg-purple-600 text-white shadow-xs"
                    : "bg-[var(--surface-soft)] text-[var(--muted-text)] hover:text-[var(--text-primary)] border border-[var(--border-main)]"
                }`}
              >
                Custom Video Link
              </button>
            </div>

            {/* Tab 1: Upload Local Video */}
            {vaultTab === "upload" ? (
              <div
                className="flex-1 flex flex-col items-center justify-center p-8 border-2 border-dashed border-[var(--border-main)] hover:border-purple-500/70 rounded-2xl bg-[var(--surface-soft)] hover:bg-[var(--surface-main)]/50 transition cursor-pointer text-center group"
                onClick={() => videoFileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const files = e.dataTransfer?.files;
                  if (files?.[0]) processSelectedFile(files[0]);
                }}
              >
                <div className="w-14 h-14 rounded-2xl bg-purple-500/10 text-purple-400 group-hover:bg-purple-500/20 group-hover:scale-110 flex items-center justify-center mb-3 transition">
                  <FiUploadCloud className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-sm text-[var(--text-primary)] mb-1">
                  Choose a video file to upload
                </h4>
                <p className="text-xs text-[var(--muted-text)] max-w-sm mb-4">
                  Drag and drop your local video here, or click to browse files.
                  Supports MP4, WebM, and QuickTime MOV up to 100 MB.
                </p>
                <button
                  type="button"
                  className="px-5 py-2 rounded-full text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-sm transition pointer-events-none"
                >
                  Browse Video Files
                </button>
              </div>
            ) : vaultTab === "drops" ? (
              <div className="overflow-y-auto flex-1 pr-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {VAULT_VIDEOS.map((vid) => (
                  <div
                    key={vid.id}
                    onClick={() => handleSelectVaultVideo(vid)}
                    className="group relative rounded-2xl border border-[var(--border-main)] bg-[var(--surface-soft)] p-3 hover:border-purple-500/50 hover:shadow-md transition cursor-pointer flex flex-col justify-between overflow-hidden"
                  >
                    {/* Video Thumbnail with duration overlay */}
                    <div className="relative aspect-video rounded-xl overflow-hidden bg-black/40 mb-2.5">
                      <img
                        src={vid.thumbnail}
                        alt={vid.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-xs text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                          <FiPlay className="w-4 h-4 fill-white text-white ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[10px] font-bold text-white">
                        {vid.duration}
                      </div>
                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-purple-600/80 backdrop-blur-xs text-[9px] font-bold text-white uppercase">
                        {vid.resolution}
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-pink-400 block mb-0.5">
                        {vid.category}
                      </span>
                      <h4 className="font-bold text-xs text-[var(--text-primary)] line-clamp-1 mb-1">
                        {vid.title}
                      </h4>
                      <p className="text-[11px] text-[var(--muted-text)] line-clamp-2 leading-relaxed">
                        {vid.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="mt-3 w-full py-1.5 rounded-xl text-xs font-bold bg-purple-600/15 text-purple-400 group-hover:bg-purple-600 group-hover:text-white transition text-center"
                    >
                      Select from Vault
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              /* Tab 2: Custom URL Input */
              <div className="flex-1 flex flex-col gap-3 py-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Paste Video URL (MP4, WebM or Stream Link):
                </label>
                <input
                  type="url"
                  placeholder="https://example.com/video.mp4"
                  value={customVideoUrl}
                  onChange={(e) => setCustomVideoUrl(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm border border-[var(--border-input)] bg-[var(--surface-input)] text-[var(--text-primary)] focus:outline-none focus:border-purple-500 transition"
                />
                <p className="text-xs text-[var(--muted-text)]">
                  Supported formats: direct .mp4, .webm, or preview links.
                </p>
                <button
                  type="button"
                  onClick={handleAttachCustomVideo}
                  disabled={!customVideoUrl.trim()}
                  className="mt-2 py-2.5 px-5 rounded-full text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-40 transition self-start cursor-pointer"
                >
                  Attach Video Link
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default HomeComposer;
