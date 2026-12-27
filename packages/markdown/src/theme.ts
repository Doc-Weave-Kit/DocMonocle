// Unlayered application rules can override any default without !important.
export const githubLight = `
@layer docmonocle {
  :host { display:block; height:100%; overflow:auto; container-type:inline-size; background:white; }
  article {
    box-sizing:border-box; max-width:1012px; margin:auto; padding:32px;
    font:normal 400 1em/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
    color:#1f2328; text-align:start; letter-spacing:normal; overflow-wrap:anywhere;
  }
  article>:first-child { margin-top:0 }
  article>:last-child, blockquote>:last-child, li>:last-child { margin-bottom:0 }
  h1,h2,h3,h4,h5,h6 { font-weight:600; line-height:1.25; margin:24px 0 16px; scroll-margin-top:16px }
  h1,h2 { padding-bottom:.3em; border-bottom:1px solid #d1d9e0 }
  h1 { font-size:2em } h2 { font-size:1.5em } h3 { font-size:1.25em }
  h4 { font-size:1em } h5 { font-size:.875em } h6 { font-size:.85em; color:#59636e }
  p,blockquote,pre,.table,ol,ul { margin:0 0 16px }
  ol,ul { padding-left:2em } li+li { margin-top:.25em }
  li>ol,li>ul { margin-bottom:0 }
  .task-list-item { list-style:none }
  .task-list-item input { margin:0 .5em .15em -1.5em; vertical-align:middle }
  a { color:#0969da; text-decoration:underline; text-underline-offset:.15em }
  strong { font-weight:600 }
  hr { border:0; height:.25em; margin:24px 0; background:#d1d9e0 }
  pre,code { font:85% ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace; border-radius:6px }
  code { background:#818b981f; padding:.2em .4em; white-space:break-spaces }
  pre { padding:16px; overflow:auto; line-height:1.45; background:#f6f8fa }
  pre code { font:inherit; padding:0; background:transparent; white-space:pre }
  blockquote { color:#59636e; padding:0 1em; border-left:.25em solid #d1d9e0 }
  .markdown-alert { color:inherit; padding:.5em 1em; border-color:var(--accent) }
  .markdown-alert-title { color:var(--accent); font-weight:600; margin-bottom:.5em }
  .markdown-alert-note { --accent:#0969da } .markdown-alert-tip { --accent:#1a7f37 }
  .markdown-alert-important { --accent:#8250df } .markdown-alert-warning { --accent:#9a6700 }
  .markdown-alert-caution { --accent:#cf222e }
  .table { overflow-x:auto; overflow-wrap:normal }
  table { border-collapse:collapse; text-align:left; width:max-content; max-width:100% }
  th,td { padding:6px 13px; border:1px solid #d1d9e0; white-space:nowrap }
  th { font-weight:600; text-align:inherit } tbody tr:nth-child(even) { background:#f6f8fa }
  [data-align=right] { text-align:right } [data-align=center] { text-align:center }
  @container (max-width:520px) {
    article { padding:16px } table { font-size:.85em } th,td { padding:.36em .46em }
    h1 { font-size:1.6em }
  }
}
`;
