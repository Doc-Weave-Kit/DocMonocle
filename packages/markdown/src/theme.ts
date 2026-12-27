// Unlayered application rules can override any default without !important.
const dark = `
  color-scheme:dark; --paper:#0d1117; --ink:#f0f6fc; --muted:#9198a1; --line:#3d444d; --link:#4493f8; --panel:#151b23;
  --tip:#3fb950; --important:#ab7df8; --warning:#d29922; --caution:#ff7b72;
  --string:#a5d6ff; --number:#79c0ff;`;
export const githubTheme = `
@layer docmonocle {
  :host { display:block; height:100%; overflow:auto; container-type:inline-size; background:var(--paper); color-scheme:light; }
  :host {
    --paper:#fff; --ink:#1f2328; --muted:#59636e; --line:#d1d9e0; --link:#0969da; --panel:#f6f8fa;
    --tip:#1a7f37; --important:#8250df; --warning:#9a6700; --caution:#cf222e;
    --string:#0a3069; --number:#0550ae;
  }
  :host([data-theme=dark]) { ${dark} }
  @media (prefers-color-scheme:dark) { :host([data-theme=auto]) { ${dark} } }
  article {
    box-sizing:border-box; max-width:1012px; margin:auto; padding:32px;
    font:normal 400 1em/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
    color:var(--ink); text-align:start; letter-spacing:normal; overflow-wrap:anywhere;
  }
  article>:first-child,article>.outline+h1 { margin-top:0 }
  article>:last-child, blockquote>:last-child, li>:last-child { margin-bottom:0 }
  h1,h2,h3,h4,h5,h6 { font-weight:600; line-height:1.25; margin:24px 0 16px; scroll-margin-top:16px }
  h1,h2 { padding-bottom:.3em; border-bottom:1px solid var(--line) }
  h1 { font-size:2em } h2 { font-size:1.5em } h3 { font-size:1.25em }
  h4 { font-size:1em } h5 { font-size:.875em } h6 { font-size:.85em; color:var(--muted) }
  p,blockquote,pre,.table,ol,ul { margin:0 0 16px }
  ol,ul { padding-left:2em } li+li { margin-top:.25em }
  li>ol,li>ul { margin-bottom:0 }
  .task-list-item { list-style:none }
  .task-list-item input { margin:0 .5em .15em -1.5em; vertical-align:middle }
  a { color:var(--link); text-decoration:underline; text-underline-offset:.15em }
  strong { font-weight:600 }
  hr { border:0; height:.25em; margin:24px 0; background:var(--line) }
  pre,code { font:85% ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace; border-radius:6px }
  code { background:#818b981f; padding:.2em .4em; white-space:break-spaces }
  pre { padding:16px; overflow:auto; line-height:1.45; background:var(--panel) }
  pre code { font:inherit; padding:0; background:transparent; white-space:pre }
  blockquote { color:var(--muted); padding:0 1em; border-left:.25em solid var(--line) }
  .markdown-alert { color:inherit; padding:.5em 1em; border-color:var(--accent) }
  .markdown-alert-title { color:var(--accent); font-weight:600; margin-bottom:.5em }
  .markdown-alert-note { --accent:var(--link) } .markdown-alert-tip { --accent:var(--tip) }
  .markdown-alert-important { --accent:var(--important) } .markdown-alert-warning { --accent:var(--warning) }
  .markdown-alert-caution { --accent:var(--caution) }
  img { max-width:100%; height:auto; vertical-align:middle }
  kbd { padding:3px 5px; border:1px solid var(--line); border-bottom-width:2px; border-radius:5px; background:var(--panel); font:85% ui-monospace,monospace }
  details { margin-bottom:16px }
  summary { cursor:pointer; font-weight:600 }
  details[open]>summary { margin-bottom:.6em }
  .outline { background:var(--panel); border:1px solid var(--line); border-radius:6px; padding:.5em .85em; font-size:.875em }
  [data-hide-outline]>.outline { display:none }
  .outline nav { max-height:35vh; overflow:auto }
  .outline a { display:block; padding-block:4px; text-decoration:none }
  .outline a:hover { text-decoration:underline }
  .code-block { background:var(--panel); border-radius:6px; margin-bottom:16px }
  .code-toolbar { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 8px 6px 16px; border-bottom:1px solid var(--line); font-size:12px; font-weight:600; color:var(--muted) }
  .code-block button { flex:none; font:500 12px/1.5 system-ui; cursor:pointer; background:var(--paper); color:var(--ink); padding:4px 8px; border:1px solid var(--line); border-radius:6px }
  .code-block button:hover { color:var(--link); border-color:currentColor }
  .code-block pre { margin:0 }
  .syntax-keyword { color:var(--caution) } .syntax-function { color:var(--important) }
  .syntax-type { color:var(--tip) } .syntax-comment { color:var(--muted) }
  .syntax-string { color:var(--string) } .syntax-number { color:var(--number) }
  .footnotes { border-top:1px solid var(--line); color:var(--muted); font-size:.875em; padding-top:1em }
  .footnotes a, sup a { text-decoration:none }
  [data-align=left] { text-align:left }
  .table { overflow-x:auto; overflow-wrap:normal }
  table { border-collapse:collapse; text-align:left; width:max-content; max-width:100% }
  th,td { padding:6px 13px; border:1px solid var(--line); white-space:nowrap }
  th { font-weight:600; text-align:inherit } tbody tr:nth-child(even) { background:var(--panel) }
  [data-align=right] { text-align:right } [data-align=center] { text-align:center }
  @container (max-width:520px) {
    :host {
    --paper:#fff; --ink:#1f2328; --muted:#59636e; --line:#d1d9e0; --link:#0969da; --panel:#f6f8fa;
    --tip:#1a7f37; --important:#8250df; --warning:#9a6700; --caution:#cf222e;
    --string:#0a3069; --number:#0550ae;
  }
  :host([data-theme=dark]) { ${dark} }
  @media (prefers-color-scheme:dark) { :host([data-theme=auto]) { ${dark} } }
  article { padding:16px } table { font-size:.85em } th,td { padding:.36em .46em }
    h1 { font-size:1.6em }
  }
}
`;
