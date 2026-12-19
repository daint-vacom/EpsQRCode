const fs = require('node:fs/promises');
const path = require('node:path');
const { createCanvas, loadImage } = require('canvas');
const dir = path.resolve('.tmp/epsqrcode-guide-work/v2');

async function image(name) { return loadImage(path.join(dir, name)); }
async function writeSingle(output, source) {
  const src = await image(source);
  const canvas = createCanvas(src.width, src.height);
  canvas.getContext('2d').drawImage(src, 0, 0);
  await fs.writeFile(path.join(dir, output), canvas.toBuffer('image/png'));
}
async function writeComposite(output, upperName, lowerName, scroll, opts = {}) {
  const [upper, lower] = await Promise.all([image(upperName), image(lowerName)]);
  const overlap = Math.round(upper.height - scroll);
  const lowerHeight = lower.height - overlap;
  const canvas = createCanvas(upper.width, upper.height + lowerHeight);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4f4f5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(upper, 0, 0);
  if (opts.rightPanelOnly) {
    const x = opts.rightPanelX ?? 607;
    ctx.drawImage(lower, x, overlap, lower.width - x, lowerHeight, x, upper.height, lower.width - x, lowerHeight);
  } else {
    ctx.drawImage(lower, 0, overlap, lower.width, lowerHeight, 0, upper.height, lower.width, lowerHeight);
  }
  await fs.writeFile(path.join(dir, output), canvas.toBuffer('image/png'));
}

(async () => {
  const singles = [
    ['04-reports.png','04-reports.jpg'],
    ['05-materials-list-advanced-filter.png','05-materials-list-advanced-filter.jpg'],
    ['07-qr-tracking-detail.png','07-qr-tracking-detail.jpg'],
    ['09-label-print-page.png','09-label-print-page.jpg'],
    ['10-inspection-needed.png','10-inspection-needed-top.jpg'],
    ['12-inspection-list-excel.png','12-inspection-list-excel.jpg'],
    ['13-handover-list.png','13-handover-list.jpg'],
    ['15-handover-qr-scan.png','15-handover-qr-scan.jpg'],
    ['17-handover-step3-signing.png','17-handover-step3-signing.jpg'],
    ['18-receipt-list.png','18-receipt-list.jpg'],
    ['19-receipt-step1-items.png','19-receipt-step1-items.jpg'],
    ['20-receipt-step2-allocation.png','20-receipt-step2-allocation.jpg'],
    ['21-warehouse-stock.png','21-warehouse-stock.jpg'],
    ['22-device-groups.png','22-device-groups.jpg'],
    ['23-device-templates.png','23-device-templates.jpg'],
    ['24-role-permissions.png','24-role-permissions.jpg'],
    ['25-settings-data-config.png','25-settings-data-config.jpg'],
    ['26-settings-templates.png','26-settings-templates.jpg'],
  ];
  for (const [out, src] of singles) await writeSingle(out, src);
  const composites = [
    ['01-dashboard-handover.png','01-dashboard-handover-top.jpg','01-dashboard-handover-bottom.jpg',280],
    ['02-dashboard-accounting.png','02-dashboard-accounting-top.jpg','02-dashboard-accounting-bottom.jpg',460],
    ['03-dashboard-inspection.png','03-dashboard-inspection-top.jpg','03-dashboard-inspection-bottom.jpg',695],
    ['06-material-form.png','06-material-form-top.jpg','06-material-form-bottom.jpg',682.4,{rightPanelOnly:true}],
    ['08-label-template-lbx.png','08-label-template-lbx-top.jpg','08-label-template-lbx-bottom.jpg',155],
    ['11-inspection-detail-form.png','11-inspection-detail-form-top.jpg','11-inspection-detail-form-bottom.jpg',185],
    ['14-handover-step1-sender.png','14-handover-step1-sender-top.jpg','14-handover-step1-sender-bottom.jpg',320],
    ['16-handover-step2-receiver-review.png','16-handover-step2-receiver-review-top.jpg','16-handover-step2-receiver-review-bottom.jpg',270],
  ];
  for (const [out, top, bottom, scroll, opts] of composites) await writeComposite(out, top, bottom, scroll, opts);
  const outputs = (await fs.readdir(dir)).filter(n => /^\d{2}-.*\.png$/.test(n)).sort();
  console.log('final PNG count:', outputs.length);
  for (const name of outputs) {
    const img = await image(name);
    console.log(name, `${img.width}x${img.height}`, (await fs.stat(path.join(dir,name))).size);
  }
})();
