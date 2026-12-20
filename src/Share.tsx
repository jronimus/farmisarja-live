import { useRef, useState, useEffect } from "react";
import { createPortal, flushSync } from "react-dom";
import { Share2, X, Copy, Download } from "lucide-react";
import { articlesEndpoint } from "./services/articles";
import "./share.css";
const endpoint = articlesEndpoint?.replace(/articles$/, "share");

export function Share({
  fi,
  title,
  path,
  capture,
  renderCapture,
}: {
  fi: boolean;
  title: string;
  path: string;
  capture: string;
  renderCapture?: () => React.ReactNode;
}) {
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  const [card, set] = useState(false);
  const [image, show] = useState("");
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  const [url, link] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, mark] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (card) ref.current?.showModal();
  }, [card]);
  const label = (fi ? "Jaa" : "Share") + " · " + title;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      mark(true);
    } catch {
      mark(false);
    }
  }
  async function start(button: HTMLButtonElement) {
    if (busy) return;
    // A detached portal keeps the current page and its sorting untouched.
    const container = renderCapture ? document.createElement("div") : null;
    if (container) flushSync(() => setStage(container));
    const source = container
      ? container.querySelector<HTMLElement>(capture)
      : (button.closest<HTMLElement>(capture) ??
        (
          button.closest(".player-modal, .price-page, .news-page") ?? document
        ).querySelector<HTMLElement>(capture));
    set(true);
    show("");
    link("");
    mark(false);
    fail(false);
    setBusy(true);
    try {
      if (!source) throw Error("Missing " + capture);
      const options = source
        .closest(".comparison-modal")
        ?.querySelectorAll<HTMLInputElement>(".comparison-options input");
      const selectedPath =
        options?.length === 4
          ? path.replace(
              "#/",
              "&filters=" +
                Array.from(options, (o) => Number(o.checked)).join("") +
                "#/",
            )
          : path;
      // A player or comparison dialog can be opened from several tabs.
      const tab = location.hash.replace(/^#\/?/, "");
      const destination =
        selectedPath.split("#")[0] +
        "#/" +
        (["ennakko", "hinnat", "uutiset", "tilastot"].includes(tab) ? tab : "");
      const { snapshot } = await import("./services/shareCapture");
      const blob = await snapshot(source);
      if (!ref.current?.open) return;
      show(URL.createObjectURL(blob));
      if (!endpoint) return;
      const response = await fetch(
        endpoint +
          "?" +
          new URLSearchParams({
            title,
            path: destination,
            lang: fi ? "fi" : "en",
          }),
        {
          method: "POST",
          headers: { "Content-Type": "image/png" },
          body: blob,
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw Error();
      const result = await response.json();
      if (!ref.current?.open) return;
      link(result.url);
      await copy(result.url);
    } catch (error) {
      console.error(error);
      fail(true);
    } finally {
      setStage(null);
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="fs-share"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          void start(e.currentTarget);
        }}
      >
        <Share2 size={15} />
      </button>
      {stage && renderCapture && createPortal(renderCapture(), stage)}
      {card &&
        createPortal(
          <dialog
            onClose={() => set(false)}
            className="fs-share-dialog"
            ref={ref}
            aria-label={label}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === ref.current) ref.current.close();
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div>
              <header>
                <b>{title}</b>
                <button
                  aria-label={fi ? "Sulje" : "Close"}
                  onClick={() => ref.current?.close()}
                >
                  <X size={18} />
                </button>
              </header>
              {image ? (
                <>
                  {" "}
                  <div className="fs-sample">
                    <img
                      src={image}
                      alt={title}
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        if (img.naturalWidth > 800)
                          img.style.minWidth = img.naturalWidth / 2 + "px";
                      }}
                    />
                  </div>
                  <p role="status">
                    {busy
                      ? fi
                        ? "Luodaan linkkiä…"
                        : "Creating link…"
                      : failed || !url
                        ? fi
                          ? "Linkkiä ei voitu luoda. Voit tallentaa kuvan."
                          : "Link unavailable. Save the image instead."
                        : copied
                          ? fi
                            ? "Linkki kopioitu."
                            : "Link copied."
                          : fi
                            ? "Linkki on valmis."
                            : "Link ready."}
                  </p>
                  {url && (
                    <>
                      <input
                        aria-label={fi ? "Jakolinkki" : "Share link"}
                        value={url}
                        readOnly
                        onFocus={(e) => e.target.select()}
                      />
                      <small>
                        {fi
                          ? "Linkin saaneet näkevät jakohetken tiedot."
                          : "Anyone with this link can see this snapshot."}
                      </small>
                    </>
                  )}
                  <footer>
                    {url && (
                      <button onClick={() => copy(url)}>
                        <Copy size={15} />
                        {fi ? "Kopioi" : "Copy"}
                      </button>
                    )}
                    {url && typeof navigator.share === "function" && (
                      <button
                        onClick={() =>
                          navigator.share({ title: title, url }).catch(() => {})
                        }
                      >
                        <Share2 size={15} />
                        {fi ? "Jaa" : "Share"}
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const a = document.createElement("a");
                        a.href = image;
                        a.download = "farmisarja.png";
                        a.click();
                      }}
                    >
                      <Download size={15} /> PNG
                    </button>
                  </footer>
                </>
              ) : (
                <p>
                  {busy
                    ? fi
                      ? "Luodaan kuvaa…"
                      : "Preparing image…"
                    : fi
                      ? "Kuvan luonti epäonnistui."
                      : "Image unavailable."}
                </p>
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
