# Articles into Card — project info for the solution page

Source of facts: README.md, code (`lib/`, `app/`), project memory. Items marked **[unknown]** are not in the code and need Nika's input. Nothing here is invented.

## 1. What it is (plain definition)

Articles into Card is a web tool that turns a link to a long article into a set of carousel-ready image cards (paraphrased text + matched photos), downloadable as PNG files. Public name on the site: "Article → cards". Repo name: museum-card-reels.

Homepage copy: "Paste any link — get a carousel-ready set of cards, ready to download." / "Cards are kept only until you download them and are deleted automatically after 1 hour — we don't store anything long-term."

Current form: an anonymous self-serve tool, built solo by Nika, running in production on Railway. Not a client engagement yet. **[unknown]** whether the solution page offers (a) the tool as-is, (b) a setup/customisation of this pipeline for a client (own brand, own sources, own templates), or both.

Origin: built for museum-type content (repo name "museum-card-reels"). The first tested source was Wikipedia (e.g. a Bauhaus article fixture).

## 2. The problem it solves (from the build decisions)

- Institutions have long-form texts (articles, exhibition texts, collection stories) but social media needs short visual cards. Turning one into the other by hand is slow.
- Photos on Wikipedia and elsewhere carry licensing risk; a careless reuse is a real problem for institutions.
- Text posted verbatim from an article reads badly on a phone; it needs rewriting into short, story-like pieces.
- On a phone there is no quick way to publish your own photos plus text as a source (solved by the Telegram bot, see 5).

## 3. How it works (user flow)

1. Paste an article URL on `/create`. Optional: choose number of cards and an optional "Focus" field (steers what the AI emphasises; it may use only what is in the article, no invented content).
2. Background processing: the article is fetched and parsed (`@extractus/article-extractor`), with a fallback that tries to recover full text when extraction is short. Images and captions are collected from the page.
3. Claude (model `claude-sonnet-5`) receives the article text and up to 20 candidate images (small previews) and returns, per card, a paraphrased text (1-3 short sentences, readable in under ~4 seconds) and the best-matching image. The cards follow the article's order as a story with beginning, middle and end; the AI picks the strongest moments instead of summarising everything. Each card carries one concrete idea (a name, a number, an event).
4. Review screen: the user edits card text, background/text colours (HEX field plus colour picker), switches the card template, swaps the image (from the article's candidate pool) or uploads their own.
5. Render: each card becomes a PNG, **1080 × 1350 px (4:5, Instagram carousel ratio)**, via satori + resvg.
6. Download: single PNGs or "Download all" as a ZIP.

Card count: slider from 5 to 12, default 7; a suggested count is ~1 card per 350 words of the article.

## 4. Card templates (5)

`image-full` (photo full-bleed, text in a rounded caption chip in the card colour), `image-full-top`, `image-top` and `image-bottom` (image band plus flat-colour text plate), `white` (centred text on flat colour). Template is auto-picked by image orientation; the user can override. Brand fonts: Jost (public/fonts) and Inter. **[unknown]** how custom branding (client colours, logo, fonts) would be handled as a paid setup.

## 5. Telegram bot (publish from a phone)

The bot takes photos (captions become figcaptions) and text messages sent in a private chat. `/publish Title` builds a page on the project's own domain (`/p/[id]`) and sends back the link, which is pasted into `/create` as a normal article. `/reset` clears the draft. Restricted to one allowed chat ID; webhook protected with a secret token. Draft lives in memory only; the published page and photos live 2 hours.
(Telegraph was tried first; its upload endpoint stopped responding, so hosting moved to the project's own domain.)

## 6. Images and licensing

- For Wikipedia sources only images from **Wikimedia Commons** are used (free licences: CC BY-SA, CC BY, public domain). Files uploaded locally to a language wiki (`/wikipedia/ru/...` etc.) can be fair-use, licensed only for that one article, so they are dropped.
- Wikimedia thumbnails are upgraded to a 1600px version for quality; images are downscaled for the AI call (cost) and for compositing.
- Quality guard: minimum 480px on the short side for re-selected/uploaded images; small fetched images are shown at natural size rather than stretched.
- User uploads accepted: JPEG, PNG, WebP, GIF, at least 480px short side, up to 10 MB.
- The tool does **not** yet add source credit / CC BY-SA mention automatically; the user copies it manually. Planned: auto-add article link and CC BY-SA mention to the caption once auto-posting exists.
- **[unknown]** how non-Wikipedia sources (a museum's own site) are treated for image rights; the Commons filter is Wikipedia-specific. The client is responsible for rights to their own images.

## 7. Privacy and data

- Jobs and generated files are auto-deleted 1 hour after creation; kept in process memory and on disk (`STORAGE_DIR`).
- No accounts, no login.
- Diagnostic log (optional, Postgres on Neon): per request only the article's domain and metrics (words on page/extracted, whether text recovery ran, number of images and captions, status, error step, card count, duration). **Not stored:** card text, user edits, uploaded images, IP addresses.
- Article text and images are sent to the Anthropic API for processing. **[unknown]** whether this should be stated on the page (recommended for transparency).

## 8. Tech stack (real, for tool tags)

Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Claude API (Anthropic SDK, model claude-sonnet-5), satori + resvg (PNG rendering), sharp (image processing), article-extractor (parsing), JSZip (bulk download), Telegram Bot API, Postgres/Neon (diagnostic log only), Railway (hosting, Docker deploy), nanoid.

## 9. Limits and honest caveats (for Problem / FAQ / expectation management)

- Input: a URL of an article only. **PDF sources are not supported yet.** Text pasted directly and Telegram-composed pages work via the bot.
- Output: static PNG cards. Not video, not animated Reels, not auto-posted to Instagram (planned, not built).
- The AI paraphrase can be wrong or miss nuance: human review is built in as a required step, and every text is editable. Facts should be checked against the source.
- Output quality depends on the source article: paywalled, JS-rendered or badly structured pages can parse poorly (a fix for lazy-loaded images on some site builders such as Tilda already exists).
- No rate limiting yet (the service is anonymous); a per-IP link limit is on the roadmap.
- Jobs live in memory: a server restart kills active jobs; files are lost on redeploy (no persistent volume connected yet); it cannot run on more than one replica.
- Cost: every generation calls the Claude API (vision tokens for images are the main cost). **[unknown]** the per-card or per-article cost and who pays it in a client engagement.
- Slider range is 5 to 12 cards.

## 10. Roadmap (from README)

PDF sources; more card templates; a processing screen with a progress bar; rate limiting per IP; auto-posting to Instagram/social with automatic source link and CC BY-SA mention in the caption.

## 11. Facts that fit the solution-page structure

- **Audience tags candidate:** Museums (built for them). **[unknown]** whether agencies serving museums are also a target.
- **Tool tags candidate:** Next.js, Claude API, Telegram Bot, PNG rendering (satori), Railway. Do not list tools that are not in the stack.
- **Deliverables candidates (if it is a setup engagement):** a working web tool on a client-owned or shared domain; card templates set up in the client's colours/fonts (**[unknown]** if offered); Telegram bot for phone publishing; documented review-and-download workflow; access handover (hosting, bot token, API key stay with the client). Keep this list matched to what Nika actually offers.
- **Project duration / Your time / My time:** **[unknown]**. Nothing in the repo tells this; needs Nika's realistic estimates.
- **Related work Nika may want to link in "You might also find useful":** other solutions on the site around content repurposing, social media workflow, online exhibition archive. **[unknown]** which pages exist.
- **Adjacent topics for "Anything else to consider":** source attribution and image rights policy; who reviews text before publishing; where the article sources live (own CMS vs Wikipedia); posting workflow after the PNGs (manual upload vs scheduler); alt text and accessibility of image cards; language of the cards (the tool follows the article's language, **[unknown]** if tested on non-English sources beyond Russian/English).

## 12. Open questions for Nika

1. Solution or demo: is the page offering a custom setup of this pipeline for a client, or the tool itself?
2. Target persona: museum professional (Giulia), agencies (Lorenzo), or both?
3. Estimates: project duration, client's time, Nika's time.
4. Branding per client: colours, fonts, logo, custom templates. Included or not?
5. Which languages should the page claim (Danish and Italian sources have not been tested per the repo)?
6. Pricing model, if the page should hint at it (fixed price vs. retainer).
7. Public link: is the live tool (Railway URL) going to be linked from the page, or not yet?
