const fs = require('node:fs/promises');
const path = require('node:path');
const { createCanvas, loadImage } = require('canvas');
const dir = path.resolve('.tmp/epsqrcode-guide-work/v2');
async function image(name) { return loadImage(path.join(dir, name)); }
async function writeComposite(output, upperName, lowerName, scroll, opts = {}) {
  const [upper, lower] = await Promise.all([image(upperName), image(lowerName)]);
  const overlap = Math.round(upper.height - scroll);
  const lowerHeight = lower.height - overlap;
  const canvas = createCanvas(upper.width, upper.height + lowerHeight);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(upper,0,0);
  if (opts.cutLeft) {
    ctx.fillStyle = opts.leftColor || '#ffffff';
    ctx.fillRect(0,upper.height,opts.cutLeft,lowerHeight);
    ctx.drawImage(lower,opts.cutLeft,overlap,lower.width-opts.cutLeft,lowerHeight,opts.cutLeft,upper.height,lower.width-opts.cutLeft,lowerHeight);
  } else if (opts.rightPanelOnly) {
    const x=opts.rightPanelX??607;
    ctx.drawImage(lower,x,overlap,lower.width-x,lowerHeight,x,upper.height,lower.width-x,lowerHeight);
  } else {
    ctx.drawImage(lower,0,overlap,lower.width,lowerHeight,0,upper.height,lower.width,lowerHeight);
  }
  await fs.writeFile(path.join(dir,output),canvas.toBuffer('image/png'));
}
async function joinHalves(topName,bottomName) {
  const [top,bottom]=await Promise.all([image(topName),image(bottomName)]);
  const canvas=createCanvas(top.width,top.height+bottom.height);
  const ctx=canvas.getContext('2d'); ctx.drawImage(top,0,0); ctx.drawImage(bottom,0,top.height);
  return canvas;
}
async function writeHalves(output,topName,bottomName) {
  const canvas=await joinHalves(topName,bottomName);
  await fs.writeFile(path.join(dir,output),canvas.toBuffer('image/png'));
}
async function writeScrolledViewportComposite(output, topA, topB, lowerA, lowerB, scroll) {
  const upper=await joinHalves(topA,topB), lower=await joinHalves(lowerA,lowerB);
  const overlap=Math.round(upper.height-scroll), appended=lower.height-overlap;
  const canvas=createCanvas(upper.width,upper.height+appended);
  const ctx=canvas.getContext('2d'); ctx.fillStyle='#f4f4f5'; ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(upper,0,0);
  ctx.drawImage(lower,0,overlap,lower.width,appended,0,upper.height,lower.width,appended);
  await fs.writeFile(path.join(dir,output),canvas.toBuffer('image/png'));
}
(async()=>{
  await writeComposite('01-dashboard-handover.png','01-dashboard-handover-top.jpg','01-dashboard-handover-bottom.jpg',280,{cutLeft:70});
  await writeComposite('02-dashboard-accounting.png','02-dashboard-accounting-top.jpg','02-dashboard-accounting-bottom.jpg',460,{cutLeft:70});
  await writeComposite('03-dashboard-inspection.png','03-dashboard-inspection-top.jpg','03-dashboard-inspection-bottom.jpg',695,{cutLeft:70});
  await writeScrolledViewportComposite('08-label-template-lbx.png','08-label-template-corrected-top.jpg','08-label-template-corrected-bottom.jpg','08-label-template-lower-top-half.jpg','08-label-template-lower-bottom-half.jpg',153.6);
  await writeHalves('09-label-print-page.png','09-print-corrected-top-half.jpg','09-print-corrected-bottom-half.jpg');
  for (const n of ['01-dashboard-handover.png','02-dashboard-accounting.png','03-dashboard-inspection.png','08-label-template-lbx.png','09-label-print-page.png']) {
    const i=await image(n); console.log(n,`${i.width}x${i.height}`,(await fs.stat(path.join(dir,n))).size);
  }
})();
