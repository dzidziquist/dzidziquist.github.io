import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { AnimatedSection } from "@/components/ui/AnimatedSection";
import { ArrowLeft, Clock, Calendar } from "lucide-react";
import { blogPosts, categoryColors } from "@/data/blogPosts";
import { useRandomColor } from "@/hooks/use-random-color";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { AppDemo } from "@/components/blog/AppDemo";

/** Tall images (phone screenshots, long diagrams) are shown narrower, so one doesn't fill several screens. */
const tallWidth = (ratio: number) => (ratio >= 1.95 ? "max-w-[320px]" : ratio >= 1.3 ? "max-w-[560px]" : "");

const HoverImage = ({ src, alt, className = "mb-10", onRatio }: { src: string; alt: string; className?: string; onRatio?: (ratio: number) => void }) => {
  const color = useRandomColor();
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={`border border-foreground overflow-hidden transition-all duration-300 ${className}`}
      style={{
        boxShadow: hovered ? `4px 4px 0px ${color.accent}` : 'var(--brutal-shadow)',
        borderColor: hovered ? color.accent : undefined,
      }}
      onMouseEnter={() => setHovered(true)}
      onFocus={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={() => setHovered(false)}
    >
      <img
        src={src}
        alt={alt}
        className="w-full h-auto"
        onLoad={(e) => onRatio?.(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth)}
      />
    </div>
  );
};

/** An image in a post, with the caption under it. Tall images are shown narrower. */
const Figure = ({ src, alt, caption, single }: { src: string; alt: string; caption?: string; single: boolean }) => {
  const [ratio, setRatio] = useState(0);
  return (
    <figure className={`m-0 ${tallWidth(ratio)} ${single ? "my-8" : ""}`}>
      <HoverImage src={src} alt={alt} className="" onRatio={setRatio} />
      {caption && <figcaption className="mt-3 text-muted-foreground text-xs leading-relaxed italic">{caption}</figcaption>}
    </figure>
  );
};

const HoverCodeBlock = ({ code }: { code: string }) => {
  const color = useRandomColor();
  const [hovered, setHovered] = useState(false);

  return (
    <pre
      tabIndex={0}
      className="brutal-card p-4 overflow-x-auto my-6 transition-all duration-300"
      onMouseEnter={() => setHovered(true)}
      onFocus={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={() => setHovered(false)}
      style={{
        borderColor: hovered ? color.accent : undefined,
        boxShadow: hovered ? `4px 4px 0px ${color.accent}` : undefined,
      }}
    >
      <code className="text-sm font-mono text-foreground whitespace-pre-wrap break-words">{code}</code>
    </pre>
  );
};

const RelatedPostCard = ({ post }: { post: typeof blogPosts[number] }) => {
  const color = useRandomColor();
  const [hovered, setHovered] = useState(false);

  return (
    <Link
      to={`/blog/${post.slug}`}
      className="brutal-card p-4 transition-all duration-300 block"
      onMouseEnter={() => setHovered(true)}
      onFocus={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={() => setHovered(false)}
      style={{
        borderColor: hovered ? color.accent : undefined,
        boxShadow: hovered ? `4px 4px 0px ${color.accent}` : undefined,
      }}
    >
      <span
        className={`brutal-tag ${hovered ? "is-hot" : ""} mb-2 inline-block transition-colors duration-300 topic-${post.category.toLowerCase()}`}
        style={{
          textTransform: 'none',
          backgroundColor: hovered ? color.accent : undefined,
          color: hovered ? color.fg : undefined,
        }}
      >
        {post.category}
      </span>
      <h4
        className="font-bold line-clamp-2 transition-colors duration-300"
        style={{ textTransform: 'none', color: hovered ? color.accent : undefined }}
      >
        {post.title}
      </h4>
    </Link>
  );
};

const BlogPost = () => {
  const { id } = useParams();
  const post = blogPosts.find(p => p.slug === id || p.id === Number(id));
  useDocumentTitle(post?.title ?? "Post not found");

  if (!post) {
    return (
      <Layout>
        <div className="container mx-auto px-6 py-24 text-center">
          <h1 className="text-2xl font-display font-bold mb-4">Post not found</h1>
          <Link to="/blog" className="inline-block rounded-[0.9rem]">
            <span className="brutal-btn bg-primary text-primary-foreground px-6 py-3 flex items-center gap-2">
              <ArrowLeft className="h-4 w-4" />
              Back to Blog
            </span>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <article className="py-12">
        {/* A reading width, even on big screens where pages otherwise widen (see .container in index.css). */}
        <div className="container mx-auto px-6 !max-w-3xl 2xl:!max-w-[52rem]">
          <AnimatedSection>
            {/* Back Link */}
            <Link to="/blog" className="inline-flex items-center gap-2 mono-label text-muted-foreground hover:text-primary transition-colors mb-8">
              <ArrowLeft className="h-4 w-4" />
              Back to Blog
            </Link>

            {/* Header */}
            <header className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <span className="brutal-tag bg-primary/10 text-primary">
                  {post.category}
                </span>
                <span className="flex items-center gap-1 mono-label text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {post.readTime}
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold mb-4" style={{ textTransform: 'none' }}>
                {post.title}
              </h1>
              <div className="flex items-center gap-4 mono-label text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {post.date}
                </span>
              </div>
            </header>

            {/* Featured Image */}
            {post.image && !post.content.startsWith(`![`) && <HoverImage src={post.image} alt={post.title} />}

            {/* Content */}
            <div className="max-w-none" style={{ textTransform: 'none' }}>
              {(() => {
                const codeBlocks: string[] = [];
                let contentWithPlaceholders = post.content.replace(/```[\s\S]*?```/g, match => {
                  codeBlocks.push(match);
                  return `___CODE_BLOCK_${codeBlocks.length - 1}___`;
                });

                const paragraphs = contentWithPlaceholders.split('\n\n');

                // Images (each with the caption under it, if any) that follow one another are shown side by side.
                const isImage = (i: number) => paragraphs[i]?.startsWith('![') ?? false;
                const isCaption = (i: number) => /^\*[^*][\s\S]*[^*]\*$/.test(paragraphs[i]?.trim() ?? '') && paragraphs[i - 1]?.startsWith('![');
                const rows = new Map<number, { image: number; caption?: number }[]>();
                const inRow = new Set<number>();
                for (let i = 0; i < paragraphs.length; ) {
                  const figures: { image: number; caption?: number }[] = [];
                  let j = i;
                  while (isImage(j)) {
                    const caption = isCaption(j + 1) ? j + 1 : undefined;
                    figures.push({ image: j, caption });
                    j = (caption ?? j) + 1;
                  }
                  if (figures.length > 0) {
                    rows.set(i, figures);
                    for (let k = i; k < j; k++) inRow.add(k);
                  }
                  i = Math.max(j, i + 1);
                }

                return paragraphs.map((paragraph, index) => {
                  const row = rows.get(index);
                  if (row) {
                    const figures = row.map(({ image, caption }) => {
                      const [, alt = "", src = ""] = paragraphs[image].match(/!\[(.*?)\]\((.*?)\)/) ?? [];
                      const text = caption !== undefined ? paragraphs[caption].trim().slice(1, -1) : undefined;
                      return <Figure key={image} src={src} alt={alt} caption={text} single={row.length === 1} />;
                    });
                    // Images that follow one another sit side by side.
                    return row.length === 1 ? figures : (
                      <div key={index} className="my-8 grid grid-cols-2 gap-3 sm:gap-6 items-start">{figures}</div>
                    );
                  }
                  if (inRow.has(index)) return null;
                  const codeBlockMatch = paragraph.match(/___CODE_BLOCK_(\d+)___/);
                  if (codeBlockMatch) {
                    const codeBlockIndex = parseInt(codeBlockMatch[1]);
                    const codeBlock = codeBlocks[codeBlockIndex];
                    const lines = codeBlock.split('\n');
                    const codeLines = lines.slice(1);
                    const code = codeLines[codeLines.length - 1] === '```' ? codeLines.slice(0, -1).join('\n') : codeLines.join('\n');
                    return <HoverCodeBlock key={index} code={code} />;
                  }
                  // [[demo name|/path/to/app/|/poster.jpg|caption]]: a live app in a phone frame.
                  const demo = paragraph.trim().match(/^\[\[demo (.+?)\|(.+?)\|(.+?)\|(.+?)\]\]$/);
                  if (demo) return <AppDemo key={index} name={demo[1]} src={demo[2]} poster={demo[3]} note={demo[4]} />;
                  if (paragraph.startsWith('## ')) {
                    return <h2 key={index} className="text-xl font-display font-bold mt-10 mb-4 pb-2">{paragraph.replace('## ', '')}</h2>;
                  }
                  if (paragraph.startsWith('### ')) {
                    return <h3 key={index} className="text-lg font-display font-semibold mt-6 mb-3">{paragraph.replace('### ', '')}</h3>;
                  }
                  if (paragraph.startsWith('![')) {
                    const match = paragraph.match(/!\[(.*?)\]\((.*?)\)/);
                    if (match) {
                      const [, alt, src] = match;
                      if (post.image && src === post.image) return null;
                      return <HoverImage key={index} src={src} alt={alt} className="my-6" />;
                    }
                  }
                  if (paragraph.includes('<iframe')) {
                    const srcMatch = paragraph.match(/src="([^"]+)"/);
                    if (srcMatch) {
                      const heightMatch = paragraph.match(/height="([^"]+)"/);
                      const heightStyle = heightMatch
                        ? { border: 'none', height: `${heightMatch[1]}px`, width: '100%', display: 'block' }
                        : { border: 'none', width: '100%', display: 'block' };
                      const iframeClass = heightMatch ? "" : "aspect-video";
                      return (
                        <div key={index} className="my-6 brutal-card overflow-hidden">
                          <iframe src={srcMatch[1]} className={iframeClass} style={heightStyle} allowFullScreen />
                        </div>
                      );
                    }
                  }

                  const formatText = (text: string) => {
                    return text.replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground font-bold">$1</strong>').replace(/(^|[^\w*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\w*])/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) =>
                      // Links to other pages on this site open in the same tab
                      href.startsWith('/')
                        ? `<a href="${href}" class="text-primary hover:underline font-bold">${label}</a>`
                        : `<a href="${href}" target="_blank" rel="noopener noreferrer" class="text-primary hover:underline font-bold">${label}</a>`);
                  };

                  if (paragraph.startsWith('- ')) {
                    const items = paragraph.split('\n').filter(line => line.startsWith('- '));
                    return (
                      <ul key={index} className="pl-5 my-4 space-y-2">
                        {items.map((item, i) => (
                          <li key={i} className="text-muted-foreground text-sm leading-relaxed relative before:content-['→'] before:absolute before:-left-5 before:text-primary before:font-bold" dangerouslySetInnerHTML={{ __html: formatText(item.replace('- ', '')) }} />
                        ))}
                      </ul>
                    );
                  }
                  if (paragraph.match(/^\d+\./)) {
                    const items = paragraph.split('\n').filter(line => line.match(/^\d+\./));
                    return (
                      <ol key={index} className="pl-6 my-4 space-y-2">
                        {items.map((item, i) => (
                          <li key={i} className="text-muted-foreground text-sm leading-relaxed list-decimal marker:text-primary marker:font-bold" dangerouslySetInnerHTML={{ __html: formatText(item.replace(/^\d+\.\s*/, '')) }} />
                        ))}
                      </ol>
                    );
                  }
                  // A paragraph that is all italics, right after an image, is that image's caption.
                  if (/^\*[^*][\s\S]*[^*]\*$/.test(paragraph.trim()) && paragraphs[index - 1]?.startsWith('![')) {
                    return <p key={index} className="text-muted-foreground text-xs leading-relaxed max-w-[560px] -mt-3 mb-8" dangerouslySetInnerHTML={{ __html: formatText(paragraph.trim()) }} />;
                  }
                  return <p key={index} className="text-muted-foreground text-sm leading-relaxed my-4" dangerouslySetInnerHTML={{ __html: formatText(paragraph) }} />;
                });
              })()}
            </div>

            {/* Related Posts */}
            <div className="mt-12 pt-6">
              <h3 className="text-lg font-display font-bold mb-4">More Articles</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {blogPosts.filter(p => p.id !== post.id).slice(0, 2).map(relatedPost => (
                  <RelatedPostCard key={relatedPost.id} post={relatedPost} />
                ))}
              </div>
            </div>
          </AnimatedSection>
        </div>
      </article>
    </Layout>
  );
};

export default BlogPost;
