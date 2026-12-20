import { articlesEndpoint } from "./articles";
import inter from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?inline";
import extended from "@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?inline";
import archivo from "@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2?inline";

// Resolve media queries in the phone viewport before the SVG is scaled for export.
function rules(list: CSSRuleList, view: Window): string {
  return Array.from(list, (r) => {
    if (r instanceof CSSMediaRule)
      return view.matchMedia(r.conditionText).matches
        ? rules(r.cssRules, view)
        : "";
    if (
      r instanceof CSSImportRule ||
      r instanceof CSSFontFaceRule ||
      r instanceof CSSKeyframesRule
    )
      return "";
    return r.cssText
      .replaceAll(":root", ".snapshot")
      .replace(/url\([^)]+\)/g, "none");
  }).join("\n");
}
function styles(view: Window) {
  return (
    Array.from(document.styleSheets, (s) => {
      try {
        return rules(s.cssRules, view);
      } catch {
        return "";
      }
    }).join("\n") +
    `
 @font-face{font-family:Inter;src:url("${inter}");font-weight:100 900}
 @font-face{font-family:Inter;src:url("${extended}");font-weight:100 900;unicode-range:U+0100-024F}
 @font-face{font-family:"Archivo Black";src:url("${archivo}")}
 html,body{margin:0!important;padding:0!important;overflow:hidden!important}
 .snapshot{background:#0b302c;display:flow-root;overflow:hidden;line-height:normal}
 .snapshot .context{display:contents!important}
 .snapshot .context::before,.snapshot .context::after{display:none!important}
 .snapshot,.snapshot *{scrollbar-gutter:auto!important;animation:none!important;transition:none!important}
 .snapshot .subject{margin:0!important;transform:none!important;max-height:none!important;height:auto!important;max-width:none!important;width:100%!important;position:relative!important;inset:auto!important}
 .snapshot :is(.player-modal-body,.match-details-body,.fs-track-list,.player-modal-content,.player-modal-scroll,.future-team-panel,.comparison-columns,.team-history-body,.future-team-comparison){height:auto!important;max-height:none!important;overflow:visible!important}
 .snapshot .comparison-columns{grid-template-columns:repeat(2,minmax(0,1fr))!important;padding:0!important;gap:6px!important}
 .snapshot :is(.team-history-body,.future-team-comparison,.player-comparison-table,.stats-grid){background:#eff1f8}
 .snapshot .comparison-team-name{display:block!important}
 .snapshot .comparison-team-picker{height:auto!important}
 .snapshot .comparison-team-name b,.snapshot .comparison-team-name small{display:block}
 .snapshot .player-comparison-table{min-width:100%}
 `
  );
}
async function inline(url: string) {
  const photo =
    /^https:\/\/resources\.premierleague\.com\/premierleague25\/photos\/players\/110x140\/(\d+)\.png$/.exec(
      url,
    );
  const src =
    photo && articlesEndpoint
      ? articlesEndpoint.replace(/articles$/, "share/portrait/" + photo[1])
      : url;
  const response = await fetch(src, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw Error("Image unavailable");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function embedImages(node: HTMLElement) {
  const files = new Map<string, Promise<string>>();
  await Promise.all(
    Array.from(node.querySelectorAll("img"), async (img) => {
      const url = img.src;
      img.removeAttribute("srcset");
      img.removeAttribute("loading");
      try {
        if (!files.has(url)) files.set(url, inline(url));
        img.src = await files.get(url)!;
        await img.decode();
      } catch {
        img.style.visibility = "hidden";
        img.removeAttribute("src");
      }
    }),
  );
}
export async function snapshot(source: HTMLElement) {
  const node = source.cloneNode(true) as HTMLElement;
  node.classList.add("subject");
  source.querySelectorAll("select").forEach((el, i) => {
    const copy = node.querySelectorAll("select")[i];
    Array.from(
      copy.options,
      (o, j) => (o.defaultSelected = j === el.selectedIndex),
    );
  });
  node
    .querySelectorAll(
      "[data-share-hide],.history-more,.live-all-players,.planning-view-prices,.planning-carousel-controls,.fs-share,.player-comparison-remove,.squad-disclosure,.planning-dense-measure,.comparison-team-picker :is(button,select,svg),.player-modal-actions,.player-modal-head>button,.match-hero-top>button,.live-number-change,script,iframe",
    )
    .forEach((el) => el.remove());
  node.querySelectorAll(".live-number[aria-label]").forEach((el) => {
    const span = el.querySelector(".live-number-window");
    if (span) span.textContent = el.getAttribute("aria-label")!.split(" (")[0];
  });
  const root = document.createElement("div");
  root.className = "snapshot";
  let child = node;
  for (
    let parent = source.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const shell = parent.cloneNode(false) as HTMLElement;
    shell.classList.add("context");

    shell.append(child);
    child = shell;
  }
  const frame = document.createElement("iframe");
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:390px;height:844px;border:0;pointer-events:none";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  document.body.append(frame);
  try {
    const doc = frame.contentDocument!,
      style = doc.createElement("style");
    style.textContent = styles(frame.contentWindow!);
    root.append(style, child);
    root.style.width = "390px";
    doc.body.append(root);
    await embedImages(node);
    void node.offsetHeight;
    await doc.fonts.ready;
    // Preserve horizontally scrollable comparisons and all selected statistics.
    const width = Math.ceil(
      Math.max(390, node.scrollWidth, node.getBoundingClientRect().width),
    );
    root.style.width = width + "px";
    const measured = Math.ceil(
      Math.max(root.getBoundingClientRect().height, node.scrollHeight),
    );
    if (!measured) throw Error("Empty snapshot");
    // Text can wrap differently in the SVG renderer. Leave transparent room
    // below the opaque element, then trim to its actual painted bottom.
    const height = measured + Math.max(48, Math.ceil(measured * 0.05));
    const scale = Math.min(
      2,
      Math.sqrt(15000000 / (width * height)),
      16000 / height,
      8000 / width,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${new XMLSerializer().serializeToString(root)}</foreignObject></svg>`;
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await image.decode();
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const edge = context.getImageData(
      Math.floor(canvas.width / 2),
      0,
      1,
      canvas.height,
    ).data;
    let bottom = canvas.height;
    while (bottom && !edge[bottom * 4 - 1]) bottom--;
    if (!bottom) throw Error("Empty snapshot");
    const result = document.createElement("canvas");
    result.width = canvas.width;
    result.height = bottom;
    result.getContext("2d")!.drawImage(canvas, 0, 0);
    canvas.width = 0;
    return await new Promise<Blob>((resolve, reject) =>
      result.toBlob(
        (b) => (b ? resolve(b) : reject(Error("PNG export failed"))),
        "image/png",
      ),
    );
  } finally {
    frame.remove();
  }
}
