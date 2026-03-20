export function buildPreview(code: string): { preview: string; codeType: "react" | "html" } {
  const isHtml = /<!doctype|<html/i.test(code.trimStart().slice(0, 20))
  if (isHtml) return { preview: code, codeType: "html" }
  
  return {
    codeType: "react",
    preview: `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>body { margin: 0; padding: 0; }</style>
  </head>
  <body>
    <div id="root"></div>
    <div id="loading-indicator" style="font-family: sans-serif; color: #666; padding: 2rem; text-align: center;">Loading Preview...</div>
    <div id="error-output" style="color: #d32f2f; background: #ffebee; border: 1px solid #ffcdd2; border-radius: 8px; padding: 16px; margin: 16px; font-family: monospace; white-space: pre-wrap; display: none;"></div>
    <textarea id="react-code" style="display: none;">${code.replace(/<\/script>/g, '<\\/script>')}</textarea>

    <script src="https://unpkg.com/react@17/umd/react.development.js" crossorigin></script>
    <script src="https://unpkg.com/react-dom@17/umd/react-dom.development.js" crossorigin></script>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js" crossorigin></script>

    <script>
      (function() {
        function startPreview() {
          const loadingIndicator = document.getElementById('loading-indicator');
          const errorOutput = document.getElementById('error-output');
          const codeTextarea = document.getElementById('react-code');
          
          if (typeof Babel === 'undefined' || typeof React === 'undefined' || typeof ReactDOM === 'undefined') {
            setTimeout(startPreview, 100);
            return;
          }

          try {
            const rawCode = codeTextarea.value;
            const transformed = Babel.transform(rawCode, { presets: ['react', 'es2015'] }).code;
            
            const script = document.createElement('script');
            script.text = transformed;
            document.head.appendChild(script);

            // Small delay to ensure script parsing
            setTimeout(() => {
              const componentToRender = typeof App !== 'undefined' ? App : (typeof window.App !== 'undefined' ? window.App : null);
              
              if (componentToRender) {
                loadingIndicator.style.display = 'none';
                ReactDOM.render(React.createElement(componentToRender), document.getElementById('root'));
              } else {
                throw new Error('Component "App" not found. Please ensure you defined "function App()".');
              }
            }, 10);
          } catch (err) {
            loadingIndicator.style.display = 'none';
            errorOutput.style.display = 'block';
            errorOutput.innerText = 'React Preview Error:\\n' + err.message;
          }
        }
        window.addEventListener('load', startPreview);
        setTimeout(startPreview, 500);
      })();
    </script>
  </body>
</html>`,
  }
}
