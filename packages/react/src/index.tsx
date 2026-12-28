import { docx, type DocxView, type DocxOptions } from "../../docx/src/index.js";
import { pptx, type PptxView, type PptxOptions } from "../../pptx/src/index.js";
export type { PptxOptions, PptxView, DocxOptions, DocxView };
import { pdf, type PdfView, type PdfOptions } from "../../pdf/src/index.js";
export type { PdfOptions, PdfView };
import { text, type TextView, type TextOptions } from "../../text/src/index.js";
export type { TextOptions, TextView };
import {
  markdown,
  type MarkdownView,
  type MarkdownStyleOptions,
  type MarkdownOptions,
} from "../../markdown/src/index.js";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { createViewer, type Source, type Phase } from "../../core/src/index.js";
import {
  excel,
  type ExcelView,
  type ExcelOptions,
} from "../../excel/src/index.js";
export type {
  Source,
  Phase,
  ExcelView,
  ExcelOptions,
  MarkdownView,
  MarkdownStyleOptions,
  MarkdownOptions,
};
export interface DocMonocleRef {
  setZoom: (zoom: number) => void;
  readonly text?: TextView;
  readonly pdf?: PdfView;
  readonly docx?: DocxView;
  readonly pptx?: PptxView;
  readonly markdown?: MarkdownView;
  readonly excel?: ExcelView;
}
export interface DocMonocleProps {
  source?: Source | null;
  type?:
    | ExcelOptions["format"]
    | "txt"
    | "log"
    | "text"
    | "pdf"
    | "docx"
    | "pptx"
    | "md"
    | "markdown";
  text?: TextOptions;
  onTextReady?: (view: TextView) => void;
  pdf?: PdfOptions;
  onPdfReady?: (view: PdfView) => void;
  docx?: DocxOptions;
  pptx?: PptxOptions;
  onDocxReady?: (view: DocxView) => void;
  onPptxReady?: (view: PptxView) => void;
  markdownWorkerUrl?: string;
  markdown?: Omit<MarkdownOptions, "workerUrl">;
  onMarkdownReady?: (view: MarkdownView) => void;
  excel?: ExcelOptions;
  zoom?: number;
  fonts?: Record<string, string>;
  workerUrl?: string;
  className?: string;
  style?: CSSProperties;
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  loadingIcon?: ReactNode;
  loadingText?: ReactNode;
  onProgress?: (phase: Phase) => void;
  onReady?: (view: ExcelView) => void;
  onError?: (error: Error) => void;
  onSheetChange?: (name: string, index: number) => void;
  onSelectionChange?: (a1: string) => void;
}
function Spinner() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      strokeWidth="3"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="13" stroke="#d9ebe2" />
      <path d="M16 3a13 13 0 0 1 13 13" stroke="#107c41" strokeLinecap="round">
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 16 16"
          to="360 16 16"
          dur="0.85s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}
export const DocMonocle = forwardRef<DocMonocleRef, DocMonocleProps>(
  function DocMonocle(props, ref) {
    const {
      source,
      type,
      zoom = 1,
      loadingIcon = <Spinner />,
      loadingText = "Loading…",
      style,
      width = "100%",
      height = "100%",
      className,
    } = props;
    const host = useRef<HTMLDivElement>(null),
      latest = useRef(props);
    const viewer = useRef<
      | ReturnType<
          typeof createViewer<
            ExcelView | TextView | PdfView | DocxView | PptxView | MarkdownView
          >
        >
      | undefined
    >(undefined);
    const config = JSON.stringify([
      {
        ...props.excel,
        csv: { ...props.excel?.csv, css: undefined, className: undefined },
      },
      props.text?.encoding,
      props.text?.workerUrl,
      props.pdf?.engine,
      props.pdf?.assetBase,
      props.pdf?.maxPages,
      props.docx?.workerUrl,
      props.pptx?.workerUrl,
      props.fonts,
      props.workerUrl,
      props.markdownWorkerUrl,
      props.markdown?.baseUrl,
      props.markdown?.allowRemoteImages,
    ]);
    const [done, setDone] = useState<{
      source: Source;
      config: string;
      type?: string;
      error?: string;
    }>();
    const current =
      done &&
      done.source === source &&
      done.config === config &&
      done.type === type
        ? done
        : undefined;
    useEffect(() => {
      latest.current = props;
    });
    useImperativeHandle(
      ref,
      () => ({
        setZoom: (z) => viewer.current?.setZoom(z),
        get excel() {
          const doc = viewer.current?.document;
          return doc && "selectSheet" in doc ? doc : undefined;
        },
        get text() {
          const doc = viewer.current?.document;
          return doc && "setTextOptions" in doc ? doc : undefined;
        },
        get pdf() {
          const doc = viewer.current?.document;
          return doc && "setPdfOptions" in doc ? doc : undefined;
        },
        get docx() {
          const doc = viewer.current?.document;
          return doc && "setDocxOptions" in doc ? doc : undefined;
        },
        get pptx() {
          const doc = viewer.current?.document;
          return doc && "setPptxOptions" in doc ? doc : undefined;
        },
        get markdown() {
          const doc = viewer.current?.document;
          return doc && "article" in doc ? doc : undefined;
        },
      }),
      [],
    );
    useEffect(() => {
      setDone(undefined);
      if (source == null || source === "") return;
      let live = true;
      const p = latest.current;
      const instance = createViewer<
        ExcelView | TextView | PdfView | DocxView | PptxView | MarkdownView
      >(host.current!, {
        zoom: p.zoom,
        plugins: [
          excel({
            ...p.excel,
            fonts: p.fonts,
            workerUrl: p.workerUrl,
            onSelectionChange: (a) => latest.current.onSelectionChange?.(a),
            onSheetChange: (name, index) =>
              latest.current.onSheetChange?.(name, index),
          }),
          text(p.text),
          pdf(p.pdf),
          docx(p.docx),
          pptx(p.pptx),
          markdown({ ...p.markdown, workerUrl: p.markdownWorkerUrl }),
        ],
        onProgress: (phase) => {
          if (live) latest.current.onProgress?.(phase);
        },
      });
      viewer.current = instance;
      instance.open(source, type).then(
        (view) => {
          if (!live) return;
          setDone({ source, config, type });
          if ("setTextOptions" in view) {
            if (latest.current.text !== p.text)
              view.setTextOptions(latest.current.text);
            latest.current.onTextReady?.(view);
          } else if ("setPdfOptions" in view) {
            if (latest.current.pdf !== p.pdf)
              view.setPdfOptions(latest.current.pdf);
            latest.current.onPdfReady?.(view);
          } else if ("setDocxOptions" in view) {
            if (latest.current.docx !== p.docx)
              view.setDocxOptions(latest.current.docx);
            latest.current.onDocxReady?.(view);
          } else if ("setPptxOptions" in view) {
            if (latest.current.pptx !== p.pptx)
              view.setPptxOptions(latest.current.pptx);
            latest.current.onPptxReady?.(view);
          } else if ("article" in view) {
            if (latest.current.markdown !== p.markdown)
              view.setStyles(latest.current.markdown);
            latest.current.onMarkdownReady?.(view);
          } else {
            if (latest.current.excel?.csv !== p.excel?.csv)
              view.setCsvStyles?.(latest.current.excel?.csv);
            latest.current.onReady?.(view);
          }
        },
        (cause) => {
          if (!live) return;
          const error =
            cause instanceof Error ? cause : new Error(String(cause));
          setDone({
            source,
            config,
            type,
            error: error.message || "Cannot load document",
          });
          latest.current.onError?.(error);
        },
      );
      return () => {
        live = false;
        instance.destroy();
        viewer.current = undefined;
      };
    }, [source, type, config, props.markdown?.assets]);
    useEffect(() => {
      const view = viewer.current?.document;
      if (view && "article" in view) view.setStyles(latest.current.markdown);
    }, [
      props.markdown?.css,
      props.markdown?.className,
      props.markdown?.theme,
      props.markdown?.outline,
    ]);
    useEffect(() => {
      const view = viewer.current?.document;
      if (view && "setCsvStyles" in view)
        view.setCsvStyles?.(latest.current.excel?.csv);
    }, [props.excel?.csv?.css, props.excel?.csv?.className]);
    useEffect(() => {
      const doc = viewer.current?.document;
      if (doc && "setTextOptions" in doc) doc.setTextOptions(props.text);
    }, [props.text]);
    useEffect(() => {
      const doc = viewer.current?.document;
      if (doc && "setPdfOptions" in doc) doc.setPdfOptions(props.pdf);
    }, [props.pdf]);
    useEffect(() => {
      const doc = viewer.current?.document;
      if (doc && "setDocxOptions" in doc) doc.setDocxOptions(props.docx);
    }, [props.docx]);
    useEffect(() => {
      const doc = viewer.current?.document;
      if (doc && "setPptxOptions" in doc) doc.setPptxOptions(props.pptx);
    }, [props.pptx]);
    useEffect(() => {
      viewer.current?.setZoom(zoom);
    }, [zoom]);
    return (
      <div
        className={className}
        aria-busy={!current}
        style={{
          width,
          height,
          minHeight: 80,
          overflow: "hidden",
          position: "relative",
          background: "white",
          ...style,
        }}
      >
        <div ref={host} style={{ position: "absolute", inset: 0 }} />
        {(!current || current.error) && (
          <div
            role={current ? "alert" : "status"}
            aria-live="polite"
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "column",
              gap: 12,
              background: "white",
              font: "14px system-ui,sans-serif",
              color: current ? "#a12b22" : "#42544a",
            }}
          >
            {current ? (
              current.error
            ) : (
              <>
                {loadingIcon}
                {loadingText}
              </>
            )}
          </div>
        )}
      </div>
    );
  },
);
export default DocMonocle;
