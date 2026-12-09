import profileCut from "@/assets/dzidzi-profile-cut.webp";
import { HobbyParagraph } from "@/components/about/HobbyParagraph";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useMotion } from "@/hooks/use-motion";
import { Layout } from "@/components/layout/Layout";
import { JourneyMap } from "@/components/about/JourneyMap";
import { AnimatedSection } from "@/components/ui/AnimatedSection";
import catIllustration from "@/assets/hobbies/waving.webp";
import profileImage from "@/assets/dzidzi-profile.png";
import { Mail, Instagram, Linkedin, Github, Award, BarChart3 } from "lucide-react";
import { useRandomColor } from "@/hooks/use-random-color";
import { useDocumentTitle } from "@/hooks/use-document-title";

const SkillTag = ({ label }: { label: string }) => {
  const color = useRandomColor();
  const [hovered, setHovered] = useState(false);

  return (
    <span
      className="brutal-tag transition-all duration-300 cursor-default"
      onMouseEnter={() => setHovered(true)}
      onFocus={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={() => setHovered(false)}
      style={{
        backgroundColor: hovered ? color.accent : undefined,
        color: hovered ? color.fg : undefined,
        borderColor: hovered ? color.accent : undefined,
      }}
    >
      {label}
    </span>
  );
};

// Softens the photo's cropped bottom and right edges into the page.
const PHOTO_FADE = "linear-gradient(to top, transparent 0%, #000 22%), linear-gradient(to left, transparent 0%, #000 16%)";

/** Preview switch: /about?p=cut (cut-out, no frame) or ?p=circle (round crop, no shadow). */
const HoverProfileImage = ({ src, alt, onClick }: { src: string; alt: string; isClicked: boolean; onClick: () => void }) => {
  const variant = new URLSearchParams(window.location.search || window.location.hash.split("?")[1] || "").get("p") ?? "cut";
  if (variant === "circle") {
    return (
      <motion.div className="cursor-pointer" onClick={onClick} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.98 }}>
        <div className="w-48 h-48 md:w-56 md:h-56 rounded-full overflow-hidden border-2 border-foreground">
          <img src={src} alt={alt} className="w-full h-full object-cover object-top" />
        </div>
      </motion.div>
    );
  }
  return (
    <motion.img
      src={profileCut}
      alt={alt}
      className="w-56 md:w-64 h-auto cursor-pointer select-none"
      style={{ maskImage: PHOTO_FADE, WebkitMaskImage: PHOTO_FADE, maskComposite: "intersect", WebkitMaskComposite: "source-in" }}
      draggable={false}
      onClick={onClick}
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
    />
  );
};

const skills = ["Tableau", "Python", "SQL", "Redshift", "Data Visualization", "Data Analysis", "Amazon Quicksight", "Core AI/ML Skills", "AWS"];

// Work links first, in the order a recruiter looks for them; social profiles sit in a quieter row below.
const contacts = [
  { icon: Mail, label: "Email", href: "mailto:maureendzifa.awumeequist@gmail.com", title: "maureendzifa.awumeequist@gmail.com" },
  { icon: Linkedin, label: "LinkedIn", href: "https://www.linkedin.com/in/maureendzifaquist" },
  { icon: Github, label: "GitHub", href: "https://github.com/dzidziquist" },
  { icon: BarChart3, label: "Tableau Public", href: "https://public.tableau.com/app/profile/maureen.dzifa.awumee.quist" },
  { icon: Award, label: "Certifications", href: "https://www.credly.com/users/maureendzifa_awumeequist/badges" },
];

/** X's logo (lucide only has the old bird). */
const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.5-7.2L4.5 22H1.4l8.1-9.3L1 2h7.2l5 6.6L18.9 2Zm-1.2 18h1.7L7.4 3.9H5.6L17.7 20Z" />
  </svg>
);
const socials = [
  { icon: XIcon, label: "X", href: "https://x.com/dzidzi_quist" },
  { icon: Instagram, label: "Instagram", href: "https://instagram.com/dzidzi_quist" },
];


/** Sticker that hops to a new spot in the colour block whenever the mouse gets close (or when tapped). */
const DodgeTag = ({ panel, start, rotate, className, style, label, children }: {
  panel: React.RefObject<HTMLDivElement>;
  start: { x: number; y: number };
  rotate: number;
  className: string;
  style: React.CSSProperties;
  label: string;
  children: React.ReactNode;
}) => {
  const tag = useRef<HTMLDivElement>(null);
  const { reduced } = useMotion();
  const [pos, setPos] = useState(start);

  const hop = (mx: number, my: number) => {
    const box = panel.current!.getBoundingClientRect();
    let best = pos, bestD = -1;
    // Keep the whole sticker inside the colour block, whatever its width.
    const t = tag.current!.getBoundingClientRect();
    const maxX = Math.max(5, 97 - (t.width / box.width) * 100);
    const maxY = Math.max(5, 95 - (t.height / box.height) * 100);
    for (let k = 0; k < 8; k++) {
      const c = { x: 3 + Math.random() * (maxX - 3), y: 3 + Math.random() * (maxY - 3) };
      const d = Math.hypot(box.left + (c.x / 100) * box.width - mx, box.top + (c.y / 100) * box.height - my);
      if (d > bestD) { best = c; bestD = d; }
    }
    setPos(best);
  };

  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      if (reduced || e.pointerType !== "mouse" || !tag.current) return;
      const r = tag.current.getBoundingClientRect();
      const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      if (Math.hypot(dx, dy) < 40) hop(e.clientX, e.clientY);
    };
    el.addEventListener("pointermove", onMove);
    return () => el.removeEventListener("pointermove", onMove);
  });

  return (
    <motion.div
      ref={tag}
      onPointerDown={(e) => e.pointerType !== "mouse" && hop(e.clientX, e.clientY)}
      role="button"
      tabIndex={0}
      aria-label={`${label} sticker. Press to move it`}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        const r = tag.current!.getBoundingClientRect();
        hop(r.left + r.width / 2, r.top + r.height / 2);
      }}
      initial={{ opacity: 0, scale: 0.6, rotate: rotate - 6 }}
      animate={{ opacity: 1, scale: 1, rotate, left: `${pos.x}%`, top: `${pos.y}%` }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className={`absolute z-20 px-2.5 py-0.5 lg:px-3 lg:py-1 rounded-full border-2 border-foreground font-bold text-xs sm:text-sm xl:text-base whitespace-nowrap cursor-pointer select-none ${className}`}
      style={{ boxShadow: "2px 2px 0 hsl(var(--foreground))", textTransform: "none", ...style }}
    >
      {children}
    </motion.div>
  );
};

/** Kristi-style colour block: accent panel, outlined blob, cut-out photo, floating tool stickers. */
const PhotoPanel = () => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [stickers, setStickers] = useState(false);
  return (
  <div ref={panelRef} className="relative overflow-hidden bg-primary pt-14 pb-28 sm:pt-16 sm:pb-32 lg:py-0 lg:sticky lg:top-[68px] lg:h-[calc(100vh-68px)] lg:self-start flex items-center justify-center">
    {/* Photo circle: lifts and tilts on hover. Below it, her journey is drawn as a dotted route to Seattle. */}
    <div className="relative w-[min(62vw,260px)] sm:w-[300px] lg:w-[64%] xl:w-[56%] lg:-mt-[10vh] max-w-[400px] aspect-square">
      <motion.div
        className="absolute inset-0 group"
        whileHover={{ y: -8, rotate: -3 }}
        // The photo steps aside while her travel stickers show in its place
        animate={{ opacity: stickers ? 0 : 1, scale: stickers ? 0.9 : 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 18, opacity: { duration: 0.6 } }}
      >
        <div
          className="absolute inset-0 rounded-full border-[3px] border-foreground overflow-hidden transition-shadow duration-300 shadow-[5px_5px_0_hsl(var(--foreground))] group-hover:shadow-[10px_10px_0_hsl(var(--foreground))]"
          style={{ background: "hsl(var(--pair))" }}
        >
          <img src={profileCut} alt="Maureen Dzifa Quist" className="absolute left-1/2 -translate-x-[46%] bottom-0 w-[96%] h-auto select-none transition-transform duration-500 group-hover:scale-105 origin-bottom" draggable={false} />
        </div>
      </motion.div>
      <JourneyMap onStickers={setStickers} />
    </div>
    <DodgeTag panel={panelRef} start={{ x: 8, y: 9 }} rotate={-8} className="font-mono" label="Curly braces" style={{ background: "hsl(var(--pair))", color: "hsl(240 5% 10%)" }}>
      <span aria-hidden>{"{ }"}</span>
    </DodgeTag>
    <DodgeTag panel={panelRef} start={{ x: 74, y: 38 }} rotate={7} className="font-mono" label="Code tag" style={{ background: "hsl(var(--pair))", color: "hsl(240 5% 10%)" }}>
      <span aria-hidden>{"</>"}</span>
    </DodgeTag>
    <DodgeTag panel={panelRef} start={{ x: 6, y: 91 }} rotate={-4} className="font-mono" label="SQL select" style={{ background: "hsl(var(--pair))", color: "hsl(240 5% 10%)" }}>
      <span aria-hidden>SELECT *</span>
    </DodgeTag>
    <DodgeTag panel={panelRef} start={{ x: 82, y: 90 }} rotate={6} className="font-mono" label="Parentheses" style={{ background: "hsl(var(--pair))", color: "hsl(240 5% 10%)" }}>
      <span aria-hidden>{"( )"}</span>
    </DodgeTag>
    <DodgeTag panel={panelRef} start={{ x: 52, y: 8 }} rotate={-4} className="font-display" label="Dzidzi" style={{ background: "hsl(var(--pair))", color: "hsl(240 5% 10%)" }}>
      Dzidzi
      <span className="inline-block w-[0.5em] h-[0.5em] ml-[0.1em] rounded-full border-2 border-foreground align-baseline" style={{ background: "hsl(var(--primary))" }} />
    </DodgeTag>
  </div>
  );
};

const About = () => {
  useDocumentTitle("About");
  return (
    <Layout>
      {/* -mt-3 pulls the colour block up to meet the header line (header is 68px, the page starts at 80px). */}
      <section className="grid lg:grid-cols-[3fr_5fr] min-h-[calc(100vh-4rem)] -mt-3">
        {/* Colour block with photo (right on desktop, top on phones) */}
        <PhotoPanel />

            {/* On wide screens the text grows and sits in the middle of the dark side instead of hugging the top left. */}
            <AnimatedSection className="lg:self-center">
              <div className="px-6 sm:px-10 lg:px-20 2xl:px-28 py-12 lg:py-16 max-w-4xl 2xl:max-w-5xl min-[2000px]:max-w-6xl min-[2000px]:mx-auto">
                <h1 className="text-5xl md:text-6xl 2xl:text-7xl min-[2000px]:text-8xl font-display font-bold mb-8">About me</h1>
                <div>
                  <div className="space-y-3 2xl:space-y-4 text-muted-foreground leading-relaxed text-sm xl:text-base 2xl:text-lg min-[2000px]:text-xl mb-5 2xl:mb-7">
                    <p>
                      I am <strong className="text-foreground">Maureen Dzifa Quist (Dzidzi)</strong>, a Business Intelligence Engineer at Amazon Specialized Selection. Before that, I spent almost two years at Amazon Prime Video building large-scale data pipelines and dashboards.
                      More recently, I've been using AI to build AI-powered tools, including a RAG knowledge assistant on AWS Bedrock with agent orchestration.
                      I built <strong className="text-foreground">Satchel</strong> too, a product with its own UI that runs on Claude Code. It brings scattered knowledge and workflows into one place and makes team onboarding simpler. I made it for myself, and now several teammates use it, including my manager. The name has a personal note: Satchel is a bag with a lantern. It carries my knowledge base and lights the way, so things get clearer as I progress.
                      I am on this AWESOME journey of being better and falling in love with working and playing with data and now, with AI agents.
                    </p>
                    <p>
                      I am a PROUD alumna of the University of Southern California, Marshall School of Business. Before working full-time at Amazon, I worked at Amazon Prime Video as a Business Intelligence Engineer Intern for Cinematic Marketing.
                    </p>
                    <p>
                      Once upon a time, I was a data consultant working with the World Food Programme (WFP) in Kabul, Afghanistan. Prior to that, I worked with Fintech Start-ups in Accra, Ghana as data analyst, data scientist intern and data engineering intern respectively. I was also a Tableau Ambassador (2023 & 2022), a Tableau Public Featured author (2021).
                    </p>
                    <p>
                      I believe and thrive in continuous learning to expand my knowledge and skillsets in solving problems.
                      I have come to understand and appreciate that data is powerful, powerful enough that everything we're building with AI rests on it.{" "}
                      <strong className="text-foreground">Let's change the world with data.</strong>
                    </p>
                  </div>

                  {/* Skills */}
                  <div className="mb-5 2xl:mb-7">
                    <h2 className="text-sm xl:text-base 2xl:text-lg min-[2000px]:text-xl font-bold text-foreground mb-2">Skills</h2>
                    <div className="flex flex-wrap gap-2">
                      {skills.map((skill) => (
                        <SkillTag key={skill} label={skill} />
                      ))}
                    </div>
                  </div>

                  {/* Hobbies */}
                  <div className="mb-5 2xl:mb-7">
                    <h2 className="text-sm xl:text-base 2xl:text-lg min-[2000px]:text-xl font-bold text-foreground mb-2">Hobbies & Favorites</h2>
                    <HobbyParagraph />
                  </div>

                  {/* Contact Links */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
                    <img
                      src={catIllustration}
                      alt="Dzidzi waving hello"
                      className="w-24 sm:w-32 2xl:w-40 min-[2000px]:w-48 h-auto object-contain"
                    />
                    <div className="min-w-0">
                      <h2 className="text-sm xl:text-base 2xl:text-lg min-[2000px]:text-xl font-bold text-foreground mb-2">Get in Touch</h2>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {contacts.map((contact) => (
                          <a
                            key={contact.label}
                            href={contact.href}
                            title={contact.title}
                            // Email opens the mail app, so it doesn't need a new tab
                            {...(contact.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener noreferrer" })}
                            className="flex items-center gap-1.5 text-xs xl:text-sm min-[2000px]:text-base font-semibold text-foreground hover:text-primary transition-colors border-b-2 border-transparent hover:border-primary"
                          >
                            <contact.icon className="w-3.5 h-3.5" />
                            {contact.label}
                          </a>
                        ))}
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] xl:text-xs min-[2000px]:text-sm text-muted-foreground">
                        <span>Also on</span>
                        {socials.map((social) => (
                          <a
                            key={social.label}
                            href={social.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            // Icon only: X's logo is the letter itself, so "X" next to it read as "X X"
                            aria-label={social.label}
                            title={social.label}
                            className="flex items-center p-0.5 hover:text-primary transition-colors"
                          >
                            <social.icon className="w-3.5 h-3.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </AnimatedSection>
      </section>
    </Layout>
  );
};

export default About;
