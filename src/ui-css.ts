/** A floating dialog panel, styled to match the rest of MK CAD. Kept out of the main module so its text does not
 *  crowd the code that builds the dialog. */
export const panelCss = (): string => 'position:fixed;left:50%;top:110px;transform:translateX(-50%);z-index:80;background:#f7f9fc;color:#1d2b3a;border:1px solid #34506f;border-radius:8px;padding:14px 16px;box-shadow:0 8px 28px #0006;font:13px system-ui,sans-serif;display:flex;flex-direction:column;gap:9px;min-width:290px';
