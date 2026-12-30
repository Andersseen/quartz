/** Shared structural styling for the floating demos. Quartz itself ships none of it. */
export const DEMO_STYLES = `
  .d16 { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-block: 0.5rem; }
  .d16 button { padding: 0.35rem 0.75rem; border: 1px solid currentColor; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; }
  .d16-drawer { background: #14141b; color: #e5e5ee; padding: 1rem; box-sizing: border-box; opacity: 1; transition: opacity 180ms ease, transform 180ms ease; }
  .d16-drawer[data-side='left'], .d16-drawer[data-side='right'] { width: min(320px, 90vw); }
  .d16-drawer[data-side='top'], .d16-drawer[data-side='bottom'] { height: min(220px, 60vh); }
  .d16-drawer[data-side='left'][data-state='opening'], .d16-drawer[data-side='left'][data-state='closing'] { transform: translateX(-24px); opacity: 0; }
  .d16-drawer[data-side='right'][data-state='opening'], .d16-drawer[data-side='right'][data-state='closing'] { transform: translateX(24px); opacity: 0; }
  .d16-drawer[data-side='top'][data-state='opening'], .d16-drawer[data-side='top'][data-state='closing'] { transform: translateY(-24px); opacity: 0; }
  .d16-drawer[data-side='bottom'][data-state='opening'], .d16-drawer[data-side='bottom'][data-state='closing'] { transform: translateY(24px); opacity: 0; }
  .d16-backdrop { background: rgb(0 0 0 / 0.5); }
  .d16-split { height: 120px; border: 1px solid #3a3a4a; border-radius: 6px; overflow: hidden; }
  .d16-split-v { height: 220px; width: 100%; }
  .d16-split [qzSplitterPanel] { padding: 0.5rem; }
  .d16-handle { background: #3a3a4a; }
  .d16-split[data-qz-resizing] .d16-handle, .d16-handle:focus-visible { background: #34d399; outline: none; }
  .d16-handle[aria-orientation='vertical'] { width: 6px; }
  .d16-handle[aria-orientation='horizontal'] { height: 6px; }
  .d16-surface { position: relative; background: #1e1e2a; color: #e5e5ee; border: 1px solid #3a3a4a; border-radius: 6px; padding: 0.5rem 0.75rem; }
  .d16-arrow { position: absolute; width: 10px; height: 10px; background: #1e1e2a; border: 1px solid #3a3a4a; transform: rotate(45deg); }
  .d16-menu { background: #1e1e2a; color: #e5e5ee; border: 1px solid #3a3a4a; border-radius: 6px; padding: 0.25rem; min-width: 180px; display: flex; flex-direction: column; }
  .d16-menu [role='menuitem'], .d16-menu [role='menuitemcheckbox'], .d16-menu [role='menuitemradio'] { text-align: start; border: 0; padding: 0.3rem 0.5rem; }
  .d16-menu [data-qz-highlighted] { background: #34d399; color: #0a0a0c; }
  .d16-menu [aria-disabled='true'] { opacity: 0.5; }
  .d16-menu [data-qz-menu-label] { font-size: 0.75rem; text-transform: uppercase; opacity: 0.7; padding: 0.3rem 0.5rem; }
  .d16-menu [role='separator'] { height: 1px; background: #3a3a4a; margin: 0.25rem 0; }
`;
