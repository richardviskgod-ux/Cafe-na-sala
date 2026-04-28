import { useEffect, useRef } from "react";

interface Bolt {
  segments: { x1: number; y1: number; x2: number; y2: number }[];
  alpha: number;
  maxAlpha: number;
  phase: "in" | "hold" | "out";
  holdFrames: number;
  color: string;
  width: number;
}

const COLORS = ["#CC00FF", "#AA00FF", "#DD44FF", "#BB00EE", "#FF00FF"];

function buildBolt(
  x: number, y: number,
  angle: number, length: number,
  segments: Bolt["segments"],
  depth = 0
) {
  const angleRad = (angle * Math.PI) / 180;
  const x2 = x + Math.cos(angleRad) * length;
  const y2 = y + Math.sin(angleRad) * length;
  segments.push({ x1: x, y1: y, x2, y2 });

  if (depth >= 6 || length < 18) return;

  const branchLen = length * (0.55 + Math.random() * 0.2);
  const fork = 25 + Math.random() * 35;

  buildBolt(x2, y2, angle - fork + Math.random() * (fork * 0.5), branchLen, segments, depth + 1);
  if (Math.random() > 0.4) {
    buildBolt(x2, y2, angle + fork - Math.random() * (fork * 0.5), branchLen * 0.7, segments, depth + 2);
  }
}

function spawnBolt(w: number, h: number): Bolt {
  const edge = Math.floor(Math.random() * 4);
  let x: number, y: number, angle: number;

  if (edge === 0) { x = Math.random() * w; y = 0; angle = 60 + Math.random() * 60; }
  else if (edge === 1) { x = w; y = Math.random() * h; angle = 150 + Math.random() * 60; }
  else if (edge === 2) { x = Math.random() * w; y = h; angle = 240 + Math.random() * 60; }
  else { x = 0; y = Math.random() * h; angle = 300 + Math.random() * 60; }

  const length = 80 + Math.random() * 140;
  const segments: Bolt["segments"] = [];
  buildBolt(x, y, angle, length, segments);

  return {
    segments,
    alpha: 0,
    maxAlpha: 0.25 + Math.random() * 0.35,
    phase: "in",
    holdFrames: Math.floor(4 + Math.random() * 8),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    width: 1 + Math.random() * 1.5,
  };
}

export function LightningBolts() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let bolts: Bolt[] = [];
    let frame = 0;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const tick = () => {
      animId = requestAnimationFrame(tick);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      frame++;
      if (frame % 55 === 0 && bolts.length < 4) {
        bolts.push(spawnBolt(canvas.width, canvas.height));
      }

      bolts = bolts.filter(b => b.alpha > 0 || b.phase !== "out");

      for (const bolt of bolts) {
        if (bolt.phase === "in") {
          bolt.alpha = Math.min(bolt.alpha + 0.12, bolt.maxAlpha);
          if (bolt.alpha >= bolt.maxAlpha) bolt.phase = "hold";
        } else if (bolt.phase === "hold") {
          bolt.holdFrames--;
          if (bolt.holdFrames <= 0) bolt.phase = "out";
        } else {
          bolt.alpha = Math.max(bolt.alpha - 0.06, 0);
        }

        ctx.save();
        ctx.globalAlpha = bolt.alpha;
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = bolt.width;
        ctx.lineCap = "round";
        ctx.shadowBlur = 18;
        ctx.shadowColor = bolt.color;

        ctx.beginPath();
        for (const seg of bolt.segments) {
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
        }
        ctx.stroke();

        ctx.shadowBlur = 40;
        ctx.lineWidth = bolt.width * 0.4;
        ctx.globalAlpha = bolt.alpha * 0.4;
        ctx.beginPath();
        for (const seg of bolt.segments) {
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
        }
        ctx.stroke();

        ctx.restore();
      }
    };

    tick();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}
