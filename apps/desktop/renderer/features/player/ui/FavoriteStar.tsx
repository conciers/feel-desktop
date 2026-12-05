import { motion, useReducedMotion } from "framer-motion";
import { StarFill, StarLine } from "@mingcute/react";
export function FavoriteStar({
  liked,
  size = 20,
}: {
  liked: boolean;
  size?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      className="inline-flex relative"
      initial={false}
      animate={
        reduced
          ? { scale: 1 }
          : {
              scale: liked ? [1, 1.3, 0.92, 1] : 1,
              rotate: liked ? [0, -12, 10, 0] : 0,
            }
      }
      transition={{ duration: 0.38 }}
    >
      {liked ? <StarFill size={size} /> : <StarLine size={size} />}
    </motion.span>
  );
}
