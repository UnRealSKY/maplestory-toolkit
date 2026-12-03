// 打包成單一 HTML：JS 與 CSS 全部內嵌，雙擊用 file:// 打開就能用，不需要任何主機。
// 給連不上 github.io 的人用（直接傳檔案過去）。
//
// file:// 不能載入外部的 module script（Chrome 會當成跨來源擋掉），延遲載入的
// import() 也一樣，所以要先打成一支 JS，再塞進 HTML 裡。
// 其餘設定（plugin、alias）照 vite.config.ts，只蓋掉跟單檔有關的那幾項。
import { build } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

const OUT = 'dist-single'
const FILE = 'maplestory-toolkit.html'

await build({
  configFile: 'vite.config.ts',
  base: './',
  build: {
    outDir: OUT,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})

const read = (rel) => fs.readFileSync(path.join(OUT, rel), 'utf8')
let html = read('index.html')
html = html.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/g, (_, src) => {
  // JS 裡出現 </script> 字樣會提早結束這個標籤
  const js = read(src).replace(/<\/script/gi, '<\\/script')
  return `<script type="module">${js}</script>`
})
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g, (_, href) => `<style>${read(href)}</style>`)
if (/(src|href)="\.\//.test(html)) throw new Error('還有沒內嵌的外部檔案')

fs.writeFileSync(path.join(OUT, FILE), html)
fs.rmSync(path.join(OUT, 'assets'), { recursive: true, force: true })
fs.rmSync(path.join(OUT, 'index.html'))
console.log(`${OUT}/${FILE}`)
