'use strict'
const byId = id => document.getElementById(id)
const plot = byId('plot')
const hour = byId('hour')
const tabs = [...document.querySelectorAll('.metrics button')]
const units = ['°C', '%', '%', 'lx']
const labels = tabs.map(tab => tab.textContent)
let metric = 0

// Daily component of simulatorPublisher.ts, sampled every 15 minutes without drift.
const day = Array.from({length:97}, (_, i) => {
  const h = i / 4
  const wave = Math.cos(Math.PI * (h - 15) / 12)
  const sun = Math.max(0, Math.sin(Math.PI * (h - 6) / 12))
  return [21.4 + 3.2 * wave, 70 - 6.2 * wave,
    38 + 3.4 * Math.cos(Math.PI * (h - 18) / 12), 28000 * sun ** 2]
})
const format = (v,k) => k === 3 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1)
let points
function draw(){
  const w = plot.clientWidth
  const series = day.map(row => row[metric])
  const min = Math.min(...series), max = Math.max(...series)
  points = series.map((v,i) => [w*i/96,190-165*(v-min)/(max-min)])
  const line = points.map(p => p.join(',')).join(' ')
  plot.innerHTML = [25,80,135,190].map(y => '<path d="M0 '+y+' H'+w+'" stroke="#d2dad3" stroke-dasharray="4 4"/>').join('') +
    '<polygon points="0,200 '+line+' '+w+',200" fill="#71814b" opacity=".10"/>'+
    '<polyline points="'+line+'" stroke="#426043" stroke-width="3" fill="none"/>'+
    '<path id="cursor" stroke="#607059" stroke-dasharray="4 4"/>'+
    '<circle id="point" r="6" fill="#a04330" stroke="white" stroke-width="2"/>'
  byId('metric').textContent = labels[metric]+' ('+units[metric]+')'
  update()
}
function update(){
  const i = Number(hour.value)
  const time = String(Math.floor(i/4)).padStart(2,'0')+':'+String(i%4*15).padStart(2,'0')
  const [x,y] = points[i]
  byId('point').setAttribute('cx',x)
  byId('point').setAttribute('cy',y)
  byId('cursor').setAttribute('d','M'+x+' 0 V205')
  hour.setAttribute('aria-valuetext',time)
  byId('time').textContent=time+'   '+format(day[i][metric],metric)+' '+units[metric]
  tabs.forEach((tab,k) => {
    tab.querySelector('strong').innerHTML=format(day[i][k],k)+'<small> '+units[k]+'</small>'
  })
}
tabs.forEach((tab,k)=>tab.addEventListener('click',()=>{
  metric=k
  tabs.forEach((el,j)=>el.setAttribute('aria-pressed',String(k===j)))
  draw()
}))
function seek(event){
  const box=plot.getBoundingClientRect()
  hour.value=Math.round(96*(event.clientX-box.left)/box.width)
  update()
}
plot.addEventListener('pointermove',seek)
plot.addEventListener('pointerdown',seek)
hour.addEventListener('input',update)
new ResizeObserver(draw).observe(plot)
draw()
const temp=byId('temp')
function check(){
  const n=Number(temp.value)
  const level=n>=36?2:n>=32?1:0
  temp.closest('.trial').dataset.level=level
  byId('reading').textContent=n.toFixed(1)+' °C'
  byId('state').textContent=['正常','高温预警','严重告警'][level]
}
temp.addEventListener('input',check)
byId('reset').addEventListener('click',()=>{temp.value=temp.defaultValue;check()})
check()
