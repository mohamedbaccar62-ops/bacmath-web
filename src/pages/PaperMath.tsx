// Keep original Unicode untouched for editing and highlight offsets.
export function PaperMath({text}:{text:string}) {
  return text.split(/((?<![\p{L}\d])\([^()\n]{1,65}\)[ \t]*\/[ \t]*\([^()\n]{1,65}\)|(?<![\p{L}\d/.,√_])(?:\d*π|\d+|[a-zA-Z])\/(?:\d+|π|[a-zA-Z])(?![\p{L}\d/²³^_]|[.,]\d)|(?<!\p{L})(?:[A-Z]{2}|[ijkuv])→(?!\s*[\p{L}\d∞+-])|[a-zA-Z]_(?:\{[a-zA-Z0-9]+\}|[a-zA-Z]|\d+)|√(?:\([^()\n]{1,45}\)|\d+|[A-Za-z]))/gu).map((token,i)=>{
    if(!(i%2))return token;
    if(token.endsWith('→'))return <span key={i} className="math-vector">{token.slice(0,-1)}</span>;
    if(token.startsWith('√'))return <span key={i} className="whitespace-nowrap">√<span className="border-t border-current">{token.slice(1)}</span></span>;
    if(token[1]==='_')return <span key={i}><i>{token[0]}</i><sub>{token.slice(2).replace(/[{}]/g,'')}</sub></span>;
    const [top,bottom]=token.startsWith('(')?token.slice(1,-1).split(/\)[ \t]*\/[ \t]*\(/):token.split('/');
    return <span key={i} className="mx-1 inline-flex max-w-full flex-col text-center align-middle leading-tight">
      <span className="border-b border-current px-1"><PaperMath text={top}/></span>
      <span className="px-1"><PaperMath text={bottom}/></span>
    </span>;
  });
}
