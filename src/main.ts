import { Application } from 'pixi.js'

const app = new Application()
await app.init({ resizeTo: window, background: '#0d0d10' })
document.body.appendChild(app.canvas)
