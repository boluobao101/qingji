'use strict';

/* 用 Electron 的离屏窗口把品牌 SVG 渲染成多尺寸 Windows 图标 */

const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SIZES = [16, 24, 32, 48, 64, 128, 256];

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 400,
    height: 400,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await win.loadFile(path.join(__dirname, 'icon.html'));
  await new Promise(resolve => setTimeout(resolve, 300));

  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 256, height: 256 });
  const pngs = SIZES.map(size => image.resize({ width: size, height: size, quality: 'best' }).toPNG());
  const count = SIZES.length;
  const headerLength = 6 + count * 16;
  const total = headerLength + pngs.reduce((sum, buffer) => sum + buffer.length, 0);
  const ico = Buffer.alloc(total);

  ico.writeUInt16LE(0, 0);
  ico.writeUInt16LE(1, 2);
  ico.writeUInt16LE(count, 4);

  let offset = headerLength;
  SIZES.forEach((size, index) => {
    const entry = 6 + index * 16;
    ico.writeUInt8(size === 256 ? 0 : size, entry);
    ico.writeUInt8(size === 256 ? 0 : size, entry + 1);
    ico.writeUInt8(0, entry + 2);
    ico.writeUInt8(0, entry + 3);
    ico.writeUInt16LE(1, entry + 4);
    ico.writeUInt16LE(32, entry + 6);
    ico.writeUInt32LE(pngs[index].length, entry + 8);
    ico.writeUInt32LE(offset, entry + 12);
    offset += pngs[index].length;
  });

  let cursor = headerLength;
  pngs.forEach(buffer => {
    buffer.copy(ico, cursor);
    cursor += buffer.length;
  });

  fs.writeFileSync(path.join(__dirname, 'icon.ico'), ico);
  fs.writeFileSync(path.join(__dirname, 'icon-preview.png'), image.toPNG());

  const bitmap = image.toBitmap();
  const cornerAlpha = bitmap[3];
  console.log(`ICON_OK bytes=${ico.length} size=${image.getSize().width}x${image.getSize().height} cornerAlpha=${cornerAlpha}`);

  win.destroy();
  app.quit();
}).catch(error => {
  console.error(error);
  app.exit(1);
});
