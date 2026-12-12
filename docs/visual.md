# sHoHop · Visuals, audio and credits

**Ho Ho Hack · 12 December 2026.** This is a noncommercial demonstration. The licenses below apply to the individual components listed. Check permissions for recordings, photographs and brand assets separately before reuse.

## Original artwork and animation

- **Logo and city.** We drew the [ribbon shield](../web/public/safe-shohop.svg), [sHoHop wordmark with a Santa hat](../web/src/Season.tsx), [city panorama](../web/src/art/AgentJourney.tsx), tram and Summer Festival stage in SVG and CSS. The character reacts to progress and server decisions. You can pause guided stories or reduce motion in your device settings.
- **Family and tree.** We drew the [figures and portraits](../web/src/FamilyFigure.tsx) in SVG, modeled the [Christmas tree](../web/public/family/pine.glb) in Blender and animated its [lights](../web/src/family-tree.ts) in the browser. Browsers without WebGL 2 show a [still image](../web/public/family/tree-poster.webp).
- **Headphones.** We built the geometry for the [Sony WH-CH720N](../web/src/headphones/ch720.ts), [Sony WH-1000XM5](../web/src/headphones/xm5.ts) and [JBL Tune 720BT](../web/src/headphones/tune.ts) in code. These models are illustrative. The gallery shows [local images](../web/public/headphones) while loading or when WebGL 2 is unavailable.
- **Gift cards and tickets.** We drew the [headphone ornament and house](../web/src/art/CardPrint.tsx), [bow](../web/src/WalletPanel.tsx) and [ticket stub](../web/src/Verify.tsx). The stripes on the ticket are decorative and contain no admission code. The three-day festival and its 500,000 visits are fictional.

## Components, icons and type

| Source | Use in sHoHop | License |
| --- | --- | --- |
| [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) · Bilal Abdullah Gürşen | [`stepSpring`](../web/src/glass/spring.ts) animates the navigation indicator. Our [React and CSS adaptations](../web/src/glass/controls.tsx) include [Tabs](https://liquidglass.onemorethink.dev/docs/tabs) and [Action Button](https://liquidglass.onemorethink.dev/docs/action-button). | MIT |
| [Three.js](https://github.com/mrdoob/three.js) | Renders the tree and headphones in WebGL 2. GLTFLoader loads the tree model. | MIT |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [DM Sans](https://github.com/googlefonts/dm-fonts) | Headings and interface text, served locally through Fontsource. | SIL OFL 1.1 |
| [Lucide](https://lucide.dev/) · Lucide Icons and Contributors | Interface icons from `lucide-react`, including Feather icons by Cole Bemis. | ISC for Lucide, MIT for Feather |
| [React](https://github.com/facebook/react) · Meta Platforms and contributors | React, React DOM and Scheduler. | MIT |

[Full licenses and credits](../web/public/NOTICE.txt) · [Dependency versions](../web/package-lock.json) · [Liquid Glass UI component registry](https://liquidglass.onemorethink.dev/r/liquid-glass.json)

## Payment and gift card marks

**Test payments.** The BLIK, Visa and Mastercard SVGs come from [Datatrans Payment Logos](https://github.com/datatrans/payment-logos/tree/b4175c79813792f1e2ab16c10cfd9f15d5af0e77/assets). The app uses unmodified local copies under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ([local license](../web/public/payment/LICENSE)). They identify simulated payment options. sHoHop takes no payments and claims no affiliation with these brands.

**Gift cards.** The [Empik mark](../web/public/payment/empik.svg) comes from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Empik.svg). The Media Expert gift card uses [text styled with CSS](../web/src/Wallet.tsx). The marks belong to their respective owners.

## Product photos and store icons

Product photos load from the external URLs supplied with each listing. The [store preview](../web/src/StorePreview.tsx) shows catalog data, the date it was checked and a link to the retailer. Its cursor movement is illustrative. The repository includes no separate publication license for retailer photos or icons.

[StoreMark](../web/src/StoreMark.tsx) embeds 22 retailer and marketplace icons, including the Media Expert app icon from [TERG SA’s App Store listing](https://apps.apple.com/pl/app/media-expert/id6444892846). For listings such as “MediaMarkt / Morele,” the icon identifies the platform. The component checks the domain on offer links and uses names alone in source summaries. It shows initials if an icon is missing, fails to load or the domain does not match.

| Store | Original icon files |
| --- | --- |
| 4F–Decathlon | [4F](https://4f.com.pl/assets/icons/favicon-32x32.png) · [ABC Fitness](https://www.abcfitness.pl/image/catalog/cart.png) · [Allegro](https://allegro.pl/favicon.ico) · [Alsen](https://www.alsen.pl/img/layout/template_alsen/alsen_favicon.png) · [Czytio.pl](https://czytio.pl/img/xfavicon-32x32.png.pagespeed.ic.M5edpV0p0R.png) · [Decathlon](https://www.decathlon.pl/favicon.ico) |
| Empik–Kaufland | [Empik](https://www.empik.com/b/mp/img/favicons/favicon-32x32.png) · [ERLI / Smartovo](https://cdn.prod.erli.tech/favicons/erli/favicon.ico) · [IKEA](https://www.ikea.com/global/assets/dwf/nav/favicon.ico) · [JBL](https://pl.jbl.com/on/demandware.static/Sites-JB-PL-Site/-/default/dw3d5a9e6f/favicon-32x32.png) · [Kaufland / SuperTechPL](https://firma.kaufland.pl/bundles/assets/themes/kaufland/favicon/favicon-32x32.png) |
| Komputronik–refurbed | [Komputronik](https://front.komputronik.pl/front-static/favicon/favicon-32x32.png) · [Loombard](https://www.loombard.pl/favicon.ico) · [Media Expert](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/90/4e/f3/904ef3c8-d568-b29e-2223-2a0d411916f6/AppIcon-0-0-1x_U007ephone-0-1-85-220.png/60x60bb.jpg) · [MediaMarkt and MediaMarkt / Morele](https://mediamarkt.pl/assets/manifest/favicon-Media-48x48.png) · [refurbed](https://www.refurbed.pl/assets/favicons/favicon-32x32.png) |
| RTV EURO AGD–zooplus | [RTV EURO AGD](https://www.euro.com.pl/static-assets/favicon.b4d3.ico) · [SkiSport](https://aktivcdn.dk/static/img/favicon/skisportfr.png?v=20261211111321) · [Sony Centre](https://scentre.pl/gfx/favicon.ico) · [Sportano](https://sportano.pl/static/version48477307824/frontend/Strix/SCommerceOne/pl_PL/Magento_Theme/apple-touch-icon-120x120.png) · [Thule](https://www.thule.com/favicon.ico?v=4) · [zooplus](https://www.zooplus.pl/favicon.ico) |

## Ticket conversations

We wrote the scripts and captions. [ElevenLabs](https://elevenlabs.io/text-to-speech) generated the recordings with Eleven v4 and the synthetic voices **Emily – Natural & Likable** and **Jonas – Deep, Clear**. The [recording notice](../web/public/dialogue/NOTICE.txt) limits use to noncommercial demonstrations with ElevenLabs credit. The application’s code license excludes these recordings. Replace them before commercial use.

The [player](../web/src/Player.tsx) synchronizes captions with two sets of prerecorded MP3 files. It never uses the microphone or places a phone call.

- **Guided story · Alt+3.** The [Polish call](../web/public/dialogue/pl/manifest.json) has seven clips, four for sHoHop and three for Leo. Each turn has [Polish captions](../web/src/polishDialogue.ts), with an English translation underneath in the English interface. If audio is unavailable, the timed captions continue. After Leo offers a screenshot, the [guided story](../web/src/showScript.ts) checks and rejects his offer, then starts monitoring the simulated registry.
- **Manual check · SF-204.** The original offer includes a German conversation between a fan and a guide. Four clips have [nine timed caption cues](../web/public/dialogue/manifest.json). Subtitles follow the interface language, English or Polish. Expand **Original German transcript** in the transcript window for the source dialogue. Replaying the audio does not repeat the offer check. Switching offers or changing the message hides the recording.

## Product marks

The sHoHop wordmark and **by MM** signature are local artwork. The homepage links to [e2e](https://e2e.com/) using its original [terminal wordmark](https://e2e.com/_next/static/immutable/media/e2e-logotype-terminal.1o-ub_niwwvx1.svg) at its native aspect ratio. The smaller symbol is the official [e2e website icon](https://e2e.com/_next/static/immutable/media/favicon-light.2-q6f0nssinhj.svg). The [Anthropic](https://github.com/simple-icons/simple-icons/blob/develop/icons/anthropic.svg) and [Claude](https://github.com/simple-icons/simple-icons/blob/develop/icons/claude.svg) SVG paths come from [Simple Icons](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md) under CC0. The marks identify the language model and testing tools and belong to their respective owners.

[Integration icon credits](mcp-logos.md)

## Design references

[Keksik’s portfolio](https://keksik.keksik-4.chatgpt.site/) inspired the bold outlines and the journey through the city. We looked to [Poland.gg](https://poland.gg/) and [NoiceSS](https://noicess.fun/) for scene composition, [Bencho](https://bencho.dev/) for button motion and [basecn](https://basecn.dev/docs/components/tooltip) for icon tooltips.

We compared typography and layouts on [Refero](https://refero.design/), [DesignMD Supply](https://www.designmd.supply/), [Design.md Store](https://designmd-store.com/), [CollectUI](https://collectui.com/), [Designeer](https://designeer.xyz/components), [Inspora](https://www.inspora.design/), [what_da_hack](https://whatdahack.pl/) and [ObsidianUI](https://www.obsidianui.dev/). We used no code, artwork or DESIGN.md files from those galleries.
