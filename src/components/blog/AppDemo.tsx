import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/hooks/use-theme";

/**
 * A live app inside a phone frame. It loads only when tapped (the app is a few MB),
 * so the post stays quick for people who just read. The app follows the site's light/dark setting.
 */
const PHONE_WIDTH = 390;

type AppDemoProps = {
  src: string;
  poster: string;
  name: string;
  note?: string;
  /** Load the app straight away, for places where opening the demo was already a tap (Journey). */
  autoStart?: boolean;
  /** Space kept free above and below the phone, so it fits the screen or the dialog it sits in. */
  reserve?: number;
  align?: "start" | "center";
};

export const AppDemo = ({ src, poster, name, note, autoStart = false, reserve = 150, align = "start" }: AppDemoProps) => {
  const [on, setOn] = useState(autoStart);
  const { theme } = useTheme();
  // The review copy (VITE_SAMPLE) is served from a sub-folder, so it links relatively.
  const sample = !!import.meta.env.VITE_SAMPLE;
  const shot = (sample ? poster.replace(/^\//, "") : poster).replace(/(\.\w+)$/, `-${theme}$1`);
  const app = sample ? `${src.replace(/^\//, "")}app.html` : src;
  // The app is laid out at a real iPhone's width (390px), then scaled down to fit the frame.
  const screen = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, height: 800 });
  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    const fit = () => {
      const scale = el.clientWidth / PHONE_WIDTH;
      setSize({ scale, height: el.clientHeight / scale });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <figure className={`m-0 flex flex-col ${align === "center" ? "items-center" : "items-start my-10"}`}>
      <div
        className="relative w-full aspect-[390/800] rounded-[44px] border-[10px] border-[#1c1c1e] bg-[#1c1c1e] overflow-hidden shadow-[var(--brutal-shadow)] dark:ring-1 dark:ring-white/25"
        // As tall as the screen allows, so the whole phone fits on a laptop.
        style={{ maxWidth: `min(340px, calc((100svh - ${reserve}px) * 0.4875))` }}
      >
        <div ref={screen} className="absolute inset-0 rounded-[34px] overflow-hidden" />
        {on ? (
          <iframe
            key={theme}
            src={`${app}?theme=${theme}`}
            title={`${name} demo`}
            className="absolute left-0 top-0 border-0 bg-background"
            style={{ width: PHONE_WIDTH, height: size.height, transform: `scale(${size.scale})`, transformOrigin: "0 0", borderRadius: 34 / size.scale }}
          />
        ) : (
          <button type="button" onClick={() => setOn(true)} className="group absolute inset-0 w-full h-full rounded-[34px] overflow-hidden" aria-label={`Try the ${name} demo`}>
            <img src={shot} alt="" className="w-full h-full object-cover object-top" />
            <span className="absolute inset-0 bg-black/45 transition-colors group-hover:bg-black/30" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 brutal-btn bg-primary text-primary-foreground px-6 py-3 whitespace-nowrap">
              Tap to try {name}
            </span>
          </button>
        )}
      </div>
      {note && <figcaption className={`mt-4 max-w-[420px] text-muted-foreground text-xs leading-relaxed italic ${align === "center" ? "text-center" : ""}`}>{note}</figcaption>}
    </figure>
  );
};
