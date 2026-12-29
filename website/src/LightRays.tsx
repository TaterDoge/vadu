import { motion } from 'motion/react';

const rays = [
  { left: 6, rotate: -18, width: 14, duration: 13 },
  { left: 17, rotate: 12, width: 8, duration: 10 },
  { left: 31, rotate: 24, width: 18, duration: 16 },
  { left: 48, rotate: 18, width: 10, duration: 12 },
  { left: 66, rotate: -14, width: 16, duration: 15 },
  { left: 79, rotate: -21, width: 8, duration: 11 },
  { left: 94, rotate: 16, width: 14, duration: 14 },
];

export function LightRays() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-radial-[at_25%_0%] from-sky-100/60 to-transparent to-70% motion-reduce:hidden"
    >
      {rays.map(({ left, rotate, width, duration }, index) => (
        <motion.div
          key={left}
          className="absolute -top-[12%] h-[130%] origin-top -translate-x-1/2 rounded-full bg-linear-to-b from-blue-300/50 via-sky-200/30 to-transparent blur-2xl"
          style={{ left: `${left}%`, width: `${width}%` }}
          animate={{
            opacity: [0.1, 0.95, 0.1],
            rotate: [rotate - 2, rotate + 2, rotate - 2],
          }}
          transition={{
            duration,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: -2 - index * 3,
          }}
        />
      ))}
    </div>
  );
}
