---
name: ai-writing-check
description: Check or rewrite site copy for signs of AI-generated writing, based on Wikipedia's "Signs of AI writing" field guide. Use before adding or editing any visible text on dzidziquist.com (pages, project write-ups, blog posts, meta descriptions), or when asked whether something "sounds like AI".
---

# AI writing check

Adapted from Wikipedia's field guide, [Wikipedia:Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) (paraphrased; CC BY-SA). Its own caveats apply here too:

- **No single sign proves anything.** Look for clusters. Perfect grammar, formal prose, a stray "additionally" or a plain sentence are not signs.
- **Don't just scrub the tells.** The guide's point is that AI text is generic: it swaps specific facts for safe, positive filler. The fix is to put the specifics back (names, numbers, dates, what actually happened), not to swap synonyms.
- **Text from before November 2022 is human by definition.** The 2020–2022 blog posts are the reference for Dzidzi's own voice.

## Dzidzi's voice (the target)

Use the About page and the 2020–2022 blog posts as the reference:

- First person, direct, warm.
- Happy to use capitals for emphasis ("AWESOME", "PROUD"), exclamation marks and the odd emoji.
- Plain verbs ("I built", "it has"), real details (Tommy the tomato, 200+ vinyls, PTU), short sentences.

Keep every fact when rewriting; change only how it's said.

## Signs to look for

### 1. Puffing up significance
Saying something "represents" or "contributes to" something bigger.
Watch for: stands/serves as, a testament/reminder to, a pivotal/crucial/key/vital role or moment, underscores/highlights its importance, reflects broader, marks a shift, turning point, evolving landscape, focal point, indelible mark, deeply rooted, setting the stage for, shaping the conversation about.

### 2. AI vocabulary (several together is the tell)
- **2023–mid-2024:** delve, tapestry, testament, intricate, interplay, meticulous, garner, boasts, bolstered, vibrant, enduring, landscape, pivotal, crucial, underscore, additionally.
- **mid-2024–2025:** align with, enhance, fostering, highlighting, showcasing, emphasizing.
- **mid-2026 on:** matters, quietly, practical, clearer, dependable, steady, leverage, multifaceted, prioritize, echoed, universally. Also more short, clipped sentences.

### 3. Dodging "is" and "has"
Swapping in "serves as", "stands as", "functions as", "represents", "boasts", "features", "offers".
Prefer plain "is" and "has".

### 4. Negative parallelisms
Correcting a misconception the reader never had:
- "not just X, but (also) Y"
- "it's not X, it's Y"
- "X, not Y"
- "no X, no Y, just Z"
- "Y rather than X". This one is the most common since mid-2026.

Use one only when the contrast is real and needed.

### 5. Rule of three
Triads of adjectives or short phrases used to sound complete: "deliberate, capable, and independent", "free, private and offline". Keep a list of three only when there really are three things.

### 6. Superficial "-ing" analysis
A clause tacked onto the end of a sentence that claims meaning: "…, highlighting the importance of", "…, ensuring", "…, reflecting", "…, contributing to", "…, fostering", "valuable insights", "resonates with".

### 7. Vague connection and attribution
- "connected with", "associated with" instead of saying how two things relate.
- "experts say", "observers note", "industry reports" with no source.

### 8. Formulas and aphorisms
- **Repeated templates:** a "Label: abstract phrase" line on every item ("The foundation: …", "The turning point: …").
- **Neat quotable closers:** "The privacy model is the architecture.", "the product is the phone."
- **Formulaic structure:** a "Challenges" or "Future outlook" section, "In summary" or "In conclusion".
- **Announcing honesty:** "Here's the honest part:", "I think that's worth saying out loud".

### 9. Style and markup
- Lots of bold.
- Lists where every item starts with a **bold label:** (inline-header lists).
- Emoji in headings.
- Title Case Headings.
- Markdown left in plain text.

### 10. Punctuation
Em dashes (—) used where a comma, colon, full stop or brackets would do. This was a strong tell from 2022 to 2026, but it counts only alongside other signs. On this site, prefer commas and full stops.

### 11. Leftovers
- **Placeholders:** "[Add …]", "[Year]", "XX".
- **Chatbot phrases:** "I hope this helps", "Certainly!", "let me know", "As of my last update".
- **Hedges:** "while details are limited", "it's important to note".

### 12. Signs of human writing (keep these)
- Plain "is" and "has".
- Specific numbers and names.
- Opinions ("I love it!").
- A little mess: a run-on sentence, capitals for emphasis, an emoji.

## How to run a check

1. **Find the text.** Most copy lives in:
   - `src/components/home/HeroSection.tsx`
   - `src/pages/About.tsx`
   - `src/components/about/HobbyParagraph.tsx`
   - `src/components/journey/JourneyStory.tsx`
   - `src/pages/Resume.tsx`
   - `src/data/portfolioProjects.ts`
   - `src/data/blogPosts.ts`
   - the meta descriptions in `index.html` and `vite.config.ts`
2. **Run a quick scan** for counts. It finds candidates only; read each hit in context:
   ```bash
   grep -nE "—|rather than|not just|serves as|stands as|testament|pivotal|crucial|showcas|highlighting|underscor|delve|tapestry|vibrant|quietly|matters|leverage" <file>
   ```
3. **Read the text as a whole.** Look for clusters, repeated templates and aphorisms. Grep can't find those.
4. **Report per page.** Give a verdict (reads human / mixed / strong AI signal), quote the exact phrases, and say which sign each one is.
5. **When fixing,** rewrite in Dzidzi's voice:
   - Keep every fact.
   - Don't invent detail.
   - Show the before and after in a preview before anything goes live.
