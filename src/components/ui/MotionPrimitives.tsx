import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from 'framer-motion';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

/**
 * Fixed 2px glowing Scroll Progress Beam flowing from River Blue #5FA1CF → Lime Meadow #9AC44B.
 */
export function ScrollProgressBeam() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 left-0 right-0 h-[2.5px] bg-gradient-to-r from-[#5FA1CF] via-[#7CC089] to-[#9AC44B] origin-left z-[70] pointer-events-none shadow-[0_0_16px_rgba(154,196,75,0.65)]"
    />
  );
}

export const ScrollProgressBar = ScrollProgressBeam;

interface FadeInBlurProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  delay?: number;
  distance?: number;
}

/**
 * Blur-to-sharp GPU-accelerated scroll entrance reveal.
 */
export function FadeInBlur({
  children,
  delay = 0,
  distance = 24,
  className = '',
  ...rest
}: FadeInBlurProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: distance, filter: 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export const FadeInUp = FadeInBlur;

interface StaggerContainerProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  staggerDelay?: number;
}

export function StaggerContainer({
  children,
  staggerDelay = 0.08,
  className = '',
  ...rest
}: StaggerContainerProps) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.15 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: staggerDelay } },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
  ...rest
}: HTMLMotionProps<'div'> & { children: ReactNode }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 22, filter: 'blur(6px)' },
        visible: {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}

export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  duration = 1.2,
  className = '',
}: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!isInView) return;
    const controls = animate(0, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [isInView, value, duration]);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  spotlightColor?: string;
  borderGlowColor?: string;
}

/**
 * Translucent Pine Glass card with dynamic mouse-tracking radial glow
 * in Lime Meadow rgba(154,196,75,0.16) and River Blue rgba(95,161,207,0.14).
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(154, 196, 75, 0.16)',
  borderGlowColor = 'rgba(95, 161, 207, 0.48)',
}: SpotlightCardProps) {
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={{ y: -5, scale: 1.01 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={`relative overflow-hidden rounded-2xl bg-[#193924]/55 backdrop-blur-xl border border-[#E5F1F9]/[0.14] shadow-[0_20px_50px_-24px_rgba(0,0,0,0.55)] ${className}`}
    >
      {/* Dynamic interior radial spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(420px circle at ${coords.x}px ${coords.y}px, ${spotlightColor}, transparent 64%)`,
        }}
      />
      {/* Masked radial border highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
        style={{
          opacity: hovered ? 1 : 0,
          background: `radial-gradient(300px circle at ${coords.x}px ${coords.y}px, ${borderGlowColor}, transparent 65%)`,
          WebkitMask:
            'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
          padding: '1px',
        }}
      />
      {/* Subtle top Mist Ice specular hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E5F1F9]/30 to-transparent transition-opacity duration-300"
        style={{ opacity: hovered ? 1 : 0.45 }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

export const GlowCard = SpotlightCard;

interface TiltStageProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}

/**
 * 3D perspective stage tilting smoothly toward the cursor on desktop.
 */
export function TiltStage({ children, className = '', maxTilt = 9 }: TiltStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const springConfig = { stiffness: 120, damping: 20, mass: 0.6 };
  const smoothX = useSpring(pointerX, springConfig);
  const smoothY = useSpring(pointerY, springConfig);

  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-maxTilt, maxTilt]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [maxTilt * 0.78, -maxTilt * 0.78]);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`relative [perspective:1200px] ${className}`}
    >
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="relative w-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

interface MagneticWrapProps {
  children: ReactNode;
  strength?: number;
  className?: string;
}

export function MagneticWrap({
  children,
  strength = 0.22,
  className = '',
}: MagneticWrapProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 220, damping: 18 });
  const springY = useSpring(y, { stiffness: 220, damping: 18 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    x.set(relX * strength);
    y.set(relY * strength);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileTap={{ scale: 0.97 }}
      style={{ x: springX, y: springY }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * Signature Grainy "Light River" diagonal mesh backdrop:
 * Flowing ribbons blending Deep Pine #193924 → Forest Moss #5E8647 → River Blue #5FA1CF
 * → glowing Lime Meadow #9AC44B highlights, masked with SVG film grain (opacity 0.06).
 */
export function AuroraBackdrop({ subtle = false }: { subtle?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${
        subtle ? 'opacity-65' : 'opacity-100'
      }`}
    >
      {/* Diagonal Forest Moss → River Blue ribbon */}
      <div
        className="animate-river-1 absolute -top-28 -left-24 w-[820px] h-[400px] rounded-full blur-[90px]"
        style={{
          background:
            'linear-gradient(115deg, rgba(25,57,36,0.9) 0%, rgba(94,134,71,0.42) 45%, rgba(95,161,207,0.34) 85%, transparent 100%)',
        }}
      />
      {/* Diagonal River Blue → Lime Meadow glow ribbon */}
      <div
        className="animate-river-2 absolute -top-16 -right-28 w-[760px] h-[420px] rounded-full blur-[96px]"
        style={{
          background:
            'linear-gradient(125deg, rgba(95,161,207,0.36) 0%, rgba(94,134,71,0.28) 52%, rgba(154,196,75,0.28) 88%, transparent 100%)',
        }}
      />
      {/* Lower diagonal soft lime/moss reflection */}
      <div
        className="animate-river-3 absolute top-44 left-1/4 w-[680px] h-[300px] rounded-full blur-[110px]"
        style={{
          background:
            'linear-gradient(110deg, rgba(154,196,75,0.16) 0%, rgba(95,161,207,0.18) 55%, rgba(25,57,36,0.2) 100%)',
        }}
      />
      {/* Organic SVG film grain / noise overlay */}
      <div className="bg-river-grain absolute inset-0" />
    </div>
  );
}

export function PageTransition({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
