/** The page before the game: it asks for the invitation code. `message` is one of the gate's own sentences. */
export function gatePage(message: string): string {
  // The form has no `action`, so it goes to the address of the page, and a room's link stays whole.
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Claudeline Champions</title>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; box-sizing: border-box;
        background: #1b2230; color: #f1e6d2; font: 20px/28px system-ui, sans-serif; }
      form { display: grid; gap: 16px; max-width: 420px; }
      h1, p { margin: 0; }
      h1 { font-size: 34px; line-height: 42px; font-weight: 500; }
      label { display: grid; gap: 6px; }
      input, button { font: inherit; padding: 10px 14px; border: 1px solid #b87a4b; color: inherit; background: #10151f; }
      button { background: #b87a4b; color: #10151f; cursor: pointer; }
      :focus-visible { outline: 3px solid #ffe2b8; outline-offset: 2px; }
      [role='alert'] { color: #ffb59a; }
    </style>
  </head>
  <body>
    <form method="post">
      <h1>Claudeline Champions</h1>
      <p>This game is private. Enter the invitation code you were sent.</p>
      <label>Invitation code
        <input name="code" required autofocus autocomplete="off" autocapitalize="characters" spellcheck="false" />
      </label>
      <button>Enter</button>${message === '' ? '' : `\n      <p role="alert">${message}</p>`}
    </form>
  </body>
</html>
`;
}
