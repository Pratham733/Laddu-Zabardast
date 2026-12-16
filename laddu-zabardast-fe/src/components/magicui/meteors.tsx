import Box from "@mui/material/Box";
import { cn } from "@/lib/utils";
import React, { useEffect, useState } from "react";

interface MeteorsProps {
  number?: number;
  minDelay?: number;
  maxDelay?: number;
  minDuration?: number;
  maxDuration?: number;
  angle?: number;
  className?: string;
}

function getMeteorStyle(
  angle: number,
  minDelay: number,
  maxDelay: number,
  minDuration: number,
  maxDuration: number,
) {
  // Diagonal movement: angle in degrees, negative for top-left to bottom-right
  const rad = (angle * Math.PI) / 180;
  const distance = 700; // px, how far the meteor travels
  const dx = Math.cos(rad) * distance;
  const dy = Math.sin(rad) * distance;
  return {
    "--angle": `${angle}deg`,
    top: "-5%",
    left: `calc(0% + ${Math.floor(Math.random() * window.innerWidth)}px)`,
    animationDelay: Math.random() * (maxDelay - minDelay) + minDelay + "s",
    animationDuration:
      Math.floor(Math.random() * (maxDuration - minDuration) + minDuration) +
      "s",
    "--dx": `${dx}px`,
    "--dy": `${dy}px`,
  } as React.CSSProperties;
}

export const Meteors = ({
  number = 20,
  minDelay = 0.2,
  maxDelay = 1.2,
  minDuration = 2,
  maxDuration = 10,
  angle = 215,
  className,
}: MeteorsProps) => {
  const [meteors, setMeteors] = useState(() =>
    Array.from({ length: number }, (_, i) => ({
      id: i,
      style: getMeteorStyle(
        angle,
        minDelay,
        maxDelay,
        minDuration,
        maxDuration,
      ),
      key: Math.random(),
    })),
  );

  // Respawn meteor after animation ends
  const handleAnimationEnd = (idx: number) => {
    setMeteors((prev) => {
      const newArr = [...prev];
      newArr[idx] = {
        id: prev[idx].id,
        style: getMeteorStyle(
          angle,
          minDelay,
          maxDelay,
          minDuration,
          maxDuration,
        ),
        key: Math.random(),
      };
      return newArr;
    });
  };

  useEffect(() => {
    // If number prop changes, update meteors
    setMeteors(
      Array.from({ length: number }, (_, i) => ({
        id: i,
        style: getMeteorStyle(
          angle,
          minDelay,
          maxDelay,
          minDuration,
          maxDuration,
        ),
        key: Math.random(),
      })),
    );
    // eslint-disable-next-line
  }, [number, angle, minDelay, maxDelay, minDuration, maxDuration]);

  return (
    <>
      {meteors.map((meteor, idx) => (
        <span
          key={meteor.key}
          style={meteor.style}
          className={cn(
            "pointer-events-none absolute size-0.5 animate-meteor-diag rounded-full bg-zinc-500 shadow-[0_0_0_1px_#ffffff10]",
            className,
          )}
          onAnimationEnd={() => handleAnimationEnd(idx)}
        >
          <Box sx={{
            pointerEvents: "none",
            position: "absolute",
            top: "50%",
            zIndex: -10,
            height: "1px",
            width: "50px",
            "--tw-translate-y": "-50%",
            transform: "translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))",
            backgroundImage: "linear-gradient(to right, var(--tw-gradient-stops))",
            "--tw-gradient-from": "#71717a var(--tw-gradient-from-position)",
            "--tw-gradient-stops": "var(--tw-gradient-from), var(--tw-gradient-to)",
            "--tw-gradient-to": "transparent var(--tw-gradient-to-position)",
          }} />
        </span>
      ))}
    </>
  );
};

export function MeteorDemo() {
  return (
    <Box sx={{
      position: "relative",
      display: "flex",
      height: "500px",
      width: "100%",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      borderRadius: "var(--radius)",
      borderWidth: "1px",
    }}>
      <Meteors number={30} />
      <span className="pointer-events-none whitespace-pre-wrap bg-gradient-to-b from-black to-gray-300/80 bg-clip-text text-center text-5xl font-semibold leading-none text-transparent dark:from-white dark:to-slate-900/10 px-4 py-2">
        Meteors
      </span>
    </Box>
  );
}
