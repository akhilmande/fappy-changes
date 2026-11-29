import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { IoPersonAdd, IoCheckmark } from "react-icons/io5";
import {
  toggleFollow,
  followStateSeeded,
  selectIsFollowing,
  selectFollowPending,
} from "../features/follow/followSlice";

// Follow / Following toggle for a creator. State comes from the follow slice so
// every instance of this button for the same creator stays in sync, and the
// optimistic flip in the slice makes the tap feel instant.
//
// Props:
//   creatorUserId  who to follow (required)
//   initialFollowing / followerCount  optional server-provided seed, so the
//     button renders correctly before the global id list has loaded
//   size    "sm" for inline use on cards, "md" (default) for profile headers
//   showCount  render the follower count next to the label
function FollowButton({
  creatorUserId,
  initialFollowing,
  followerCount,
  size = "md",
  showCount = false,
  className = "",
}) {
  const dispatch = useDispatch();
  const currentUserId = useSelector((state) => state.auth.user?.id);
  const following = useSelector(selectIsFollowing(creatorUserId));
  const pending = useSelector(selectFollowPending(creatorUserId));
  const count = useSelector((state) => state.follow.followerCounts[creatorUserId]);

  // Seed the store from whatever the parent already knows (a post's
  // `followingCreator`, a profile's `following`) so we never flash the wrong
  // label while the ids request is still in flight.
  useEffect(() => {
    if (!creatorUserId) return;
    if (initialFollowing === undefined && followerCount === undefined) return;
    dispatch(
      followStateSeeded({
        creatorUserId,
        following: initialFollowing,
        followerCount,
      }),
    );
    // Only seed on mount / when the creator changes — later prop churn must not
    // stomp on a follow the user just performed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, creatorUserId]);

  // You can't follow yourself, and there's nothing to follow without an id.
  if (!creatorUserId || creatorUserId === currentUserId) return null;

  const shownCount = count ?? followerCount;

  const handleClick = (event) => {
    // These buttons often sit inside a <Link> card — don't navigate on tap.
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    dispatch(toggleFollow({ creatorUserId, next: !following }));
  };

  const small = size === "sm";
  const base = small
    ? "px-3 py-1 text-[13px] gap-1"
    : "px-4 py-2 text-[15px] gap-2";
  const tone = following
    ? "border border-gray-400 text-gray-600 hover:border-red-400 hover:text-red-500"
    : "border border-[#8d5bff] text-white bg-linear-to-r from-[#8d5bff] to-[#d16bff] hover:opacity-90";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      title={following ? "Unfollow this creator" : "Follow this creator"}
      className={`inline-flex items-center justify-center rounded-full font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed ${base} ${tone} ${className}`}
    >
      {following ? <IoCheckmark /> : <IoPersonAdd />}
      <span>{following ? "Following" : "Follow"}</span>
      {showCount && Number.isFinite(shownCount) && (
        <span className="opacity-80">· {shownCount}</span>
      )}
    </button>
  );
}

export default FollowButton;
