import type { PageKind, ScanPage } from '../../supabase/functions/_shared/photoPages.ts';

export type Point={x:number;y:number};
export const fullPage=():Point[]=>[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];

function surface(w:number,h:number) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
  return ctx;
}

export async function loadPhoto(file:File) {
  if(file.size>24*1024*1024||!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) throw Error('format');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  try {
    const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
    const ctx=surface(Math.round(bitmap.width*scale),Math.round(bitmap.height*scale));
    ctx.drawImage(bitmap,0,0,ctx.canvas.width,ctx.canvas.height);
    return ctx.canvas;
  } finally {bitmap.close();}
}

export function rotate(canvas:HTMLCanvasElement) {
  const ctx=surface(canvas.height,canvas.width);
  ctx.translate(canvas.height,0);ctx.rotate(Math.PI/2);ctx.drawImage(canvas,0,0);
  return ctx.canvas;
}

// Map the unit square onto the selected quadrilateral with a projective transform.
export function projection(points:Point[]) {
  const [a,b,c,d]=points;
  for(let i=0;i<4;i++){
    const p=points[i],q=points[(i+1)%4],r=points[(i+2)%4];
    if((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)<0.005) throw Error('corners');
  }
  const x=b.x-c.x,y=b.y-c.y,z=d.x-c.x,w=d.y-c.y;
  const sx=a.x-b.x+c.x-d.x,sy=a.y-b.y+c.y-d.y;
  const g=(sx*w-sy*z)/(x*w-y*z),h=(sy*x-sx*y)/(x*w-y*z);
  return [b.x-a.x+g*b.x,d.x-a.x+h*d.x,a.x,b.y-a.y+g*b.y,d.y-a.y+h*d.y,a.y,g,h];
}

export async function preparePhoto(canvas:HTMLCanvasElement,corners:Point[],kind:PageKind,enhance:boolean,handwritten=false) {
  const {width:sw,height:sh}=canvas;
  const src=canvas.getContext('2d')!.getImageData(0,0,sw,sh).data;
  const length=(a:Point,b:Point)=>Math.hypot((a.x-b.x)*sw,(a.y-b.y)*sh);
  const [a,b,c,d]=corners;
  const w=Math.max(length(a,b),length(c,d)),h=Math.max(length(a,d),length(b,c));
  const scale=Math.min(1,1800/Math.max(w,h));
  const width=Math.round(w*scale),height=Math.round(h*scale);
  if(Math.min(width,height)<100) throw Error('small');
  const ctx=surface(width,height),frame=ctx.createImageData(width,height);
  const [m,n,o,p,q,r,g,k]=projection(corners);
  let sum=0,edges=0;
  for(let j=0;j<height;j++){
    const v=(j+.5)/height;
    for(let i=0;i<width;i++){
      const u=(i+.5)/width,den=1+g*u+k*v;
      const x=Math.min(sw-1,Math.max(0,Math.floor((m*u+n*v+o)*sw/den)));
      const y=Math.min(sh-1,Math.max(0,Math.floor((p*u+q*v+r)*sh/den)));
      const from=4*(y*sw+x),to=4*(j*width+i);
      for(let t=0;t<3;t++)frame.data[to+t]=enhance&&!handwritten?(src[from+t]-120)*1.2+126:src[from+t];
      frame.data[to+3]=255;
      const green=frame.data[to+1];
      sum+=green;
      if(i&&Math.abs(green-frame.data[to-4+1])>45)edges++;
    }
  }
  if(handwritten&&enhance)enhanceInk(frame.data,width,height);
  ctx.putImageData(frame,0,0);
  const warning=sum/(width*height)<76?'Photo sombre':Math.max(width,height)<620?'Résolution faible':
    edges/(width*height)<0.002?'Photo possiblement floue ou vide':'';
  const zoom=handwritten?Math.min(3,Math.max(1,1200/Math.max(width,height))):1;
  const output=zoom===1?ctx:surface(Math.round(width*zoom),Math.round(height*zoom));
  if(output!==ctx)output.drawImage(ctx.canvas,0,0,output.canvas.width,output.canvas.height);
  const image=await new Promise<Blob>((resolve,reject)=>output.canvas.toBlob(b=>b?resolve(b):reject(Error('jpeg')),'image/jpeg',handwritten?0.92:0.84));
  const page:ScanPage={image,width:output.canvas.width,height:output.canvas.height,kind,handwritten};
  return {page,warning};
}

// A bright sheet against a darker background. Leave ambiguous pages uncropped.
export function detectCorners(canvas:HTMLCanvasElement):Point[] {
  const ctx=surface(100,100);
  ctx.drawImage(canvas,0,0,100,100);
  const pixels=ctx.getImageData(0,0,100,100).data;
  let border=0,center=0;
  for(let y=0;y<100;y++)for(let x=0;x<100;x++){
    const light=pixels[(y*100+x)*4+1];
    if(!x||!y||x===99||y===99)border+=light/396;
    if(x>=30&&x<70&&y>=30&&y<70)center+=light/1600;
  }
  if(center-border<55)return fullPage();
  const corners=fullPage().map(({x,y})=>{
    const dx=x?1:-1,dy=y?1:-1;
    let best=-Infinity,point={x,y};
    for(let j=1;j<99;j++)for(let i=1;i<99;i++){
      const score=i*dx+j*dy;
      if(score<=best||[0,-1,1,-100,100].some(k=>pixels[(j*100+i+k)*4+1]<(center+border)/2)) continue;
      best=score;point={x:Math.min(1,Math.max(0,(i+dx*3)/100)),y:Math.min(1,Math.max(0,(j+dy*3)/100))};
    }
    return point;
  });
  if(corners.some((p,i)=>Math.hypot(p.x-fullPage()[i].x,p.y-fullPage()[i].y)>.38))return fullPage();
  return corners;
}

// Estimate local paper brightness so shadows do not hide faint strokes.
export function enhanceInk(data:Uint8ClampedArray,width:number,height:number) {
  const stride=width+1;
  const sums=new Uint32Array(stride*(height+1));
  const radius=Math.max(9,Math.round(Math.max(width,height)/30));
  for(let y=0;y<height;y++){
    let row=0;
    for(let x=0;x<width;x++){
      const i=4*(y*width+x);
      row+=Math.min(data[i],data[i+1],data[i+2]);
      sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+row;
    }
  }
  for(let y=0;y<height;y++){
    const top=Math.max(0,y-radius),bottom=Math.min(height,y+radius+1);
    for(let x=0;x<width;x++){
      const left=Math.max(0,x-radius),right=Math.min(width,x+radius+1);
      const total=sums[bottom*stride+right]-sums[bottom*stride+left]-sums[top*stride+right]+sums[top*stride+left];
      const mean=total/((right-left)*(bottom-top));
      const i=4*(y*width+x);
      const ink=Math.min(data[i],data[i+1],data[i+2]);
      data[i]=data[i+1]=data[i+2]=245+5*(ink-mean);
    }
  }
}
