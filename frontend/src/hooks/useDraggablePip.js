import { useCallback, useEffect, useRef, useState } from "react";

const clamp = (val, min, max) => Math.min(Math.max(val, min), Math.max(min, max));

/**
 * Enables touch & mouse dragging for a floating PiP video preview inside a stage
 * container, snapping horizontally to the nearest edge on release like WhatsApp.
 * Distinguishes clean taps (< dragThreshold px) from drags and triggers onTap.
 */
export function useDraggablePip({
  edgePadding = 12,
  topPadding = 76,
  bottomPadding = 12,
  dragThreshold = 6,
  onTap,
} = {}) {
  const stageRef = useRef(null);
  const pipRef = useRef(null);
  const dragRef = useRef(null);
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;

  const [position, setPosition] = useState(null); // { x, y } once moved
  const [isDragging, setIsDragging] = useState(false);

  const getBounds = useCallback(() => {
    const stage = stageRef.current;
    const pip = pipRef.current;
    if (!stage || !pip) return null;
    const stageRect = stage.getBoundingClientRect();
    const pipRect = pip.getBoundingClientRect();
    return {
      stageRect,
      pipRect,
      minX: edgePadding,
      maxX: Math.max(edgePadding, stageRect.width - pipRect.width - edgePadding),
      minY: topPadding,
      maxY: Math.max(topPadding, stageRect.height - pipRect.height - bottomPadding),
    };
  }, [edgePadding, topPadding, bottomPadding]);

  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => {
        if (!prev) return prev;
        const bounds = getBounds();
        if (!bounds) return prev;
        const snapRight = prev.x + bounds.pipRect.width / 2 > bounds.stageRect.width / 2;
        return {
          x: snapRight ? bounds.maxX : bounds.minX,
          y: clamp(prev.y, bounds.minY, bounds.maxY),
        };
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [getBounds]);

  const onPointerDown = useCallback(
    (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const bounds = getBounds();
      if (!bounds) return;

      const originX = bounds.pipRect.left - bounds.stageRect.left;
      const originY = bounds.pipRect.top - bounds.stageRect.top;

      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX,
        originY,
        moved: false,
      };

      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    [getBounds]
  );

  const onPointerMove = useCallback(
    (e) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) <= dragThreshold) return;
        drag.moved = true;
        setIsDragging(true);
      }

      const bounds = getBounds();
      if (!bounds) return;

      const nextX = clamp(drag.originX + dx, bounds.minX, bounds.maxX);
      const nextY = clamp(drag.originY + dy, bounds.minY, bounds.maxY);
      setPosition({ x: nextX, y: nextY });
    },
    [getBounds, dragThreshold]
  );

  const finishDrag = useCallback(
    (e) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      setIsDragging(false);

      if (!drag.moved) {
        if (e.type === "pointerup") {
          onTapRef.current?.();
        }
        return;
      }

      const bounds = getBounds();
      if (!bounds) return;

      setPosition((prev) => {
        if (!prev) return prev;
        const centerX = prev.x + bounds.pipRect.width / 2;
        const snapX = centerX < bounds.stageRect.width / 2 ? bounds.minX : bounds.maxX;
        return {
          x: snapX,
          y: clamp(prev.y, bounds.minY, bounds.maxY),
        };
      });
    },
    [getBounds]
  );

  return {
    stageRef,
    pipRef,
    position,
    isDragging,
    pipHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
